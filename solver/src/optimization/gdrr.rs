use std::cmp::Ordering;
use std::collections::VecDeque;

use ordered_float::NotNan;
use rand::RngExt;
use rand::prelude::SliceRandom;
use rand::rngs::SmallRng;
use serde::Serialize;
use web_time::Instant;

use crate::core::cost::Cost;
use crate::core::entities::parttype::PartType;
use crate::core::insertion::insertion_blueprint::InsertionBlueprint;
use crate::core::layout_index::LayoutIndex;
use crate::optimization::config::Config;
use crate::optimization::instance::Instance;
use crate::optimization::problem::Problem;
use crate::optimization::rr::insertion_option_cache::InsertionOptionCache;
use crate::optimization::solutions::problem_solution::ProblemSolution;
use crate::optimization::solutions::solution::Solution;
use crate::util::{assertions, blink};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub iterations: usize,
    pub improved: bool,
    pub done: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub best_cost: Option<Cost>,
}

/// Estado persistente de la búsqueda LAHC.
pub struct Search<'a> {
    config: &'a Config,
    problem: Problem<'a>,
    empty_cost: Cost,
    history: VecDeque<Cost>,
    local_optimum: Option<ProblemSolution<'a>>,
    insertion_cache: InsertionOptionCache<'a>,
    best_complete: Option<ProblemSolution<'a>>,
    best_incomplete: Option<ProblemSolution<'a>>,
    mat_limit: u64,
    min_sheet_value: Option<u64>,
    iterations: usize,
}

impl<'a> Search<'a> {
    pub fn new(instance: &'a Instance, config: &'a Config) -> Self {
        let mut problem = Problem::new(
            instance,
            config.random_seed,
            config.leftover_valuation_power,
        );
        let empty_cost = problem.cost();
        let empty_solution = problem.create_solution(None, Some(empty_cost.clone()));
        let mut history = VecDeque::new();
        history.push_back(empty_cost.clone());
        Self {
            config,
            problem,
            empty_cost,
            history,
            local_optimum: None,
            insertion_cache: InsertionOptionCache::new(instance),
            best_complete: empty_solution.is_complete().then(|| empty_solution.clone()),
            best_incomplete: (!empty_solution.is_complete()).then_some(empty_solution),
            mat_limit: u64::MAX,
            min_sheet_value: instance.available_min_sheet_value(),
            iterations: 0,
        }
    }

    pub fn best(&self) -> &ProblemSolution<'a> {
        self.best_complete
            .as_ref()
            .or(self.best_incomplete.as_ref())
            .unwrap()
    }

    fn done(&self) -> bool {
        self.iterations >= self.config.max_rr_iterations.unwrap_or(usize::MAX)
            || self.min_sheet_value.is_none()
            || self.best_complete.as_ref().is_some_and(|solution| {
                solution.cost().material_cost <= self.min_sheet_value.unwrap_or(0)
                    && solution.cost().cuts == 0
            })
    }

    pub fn step(&mut self, budget_ms: f64) -> Progress {
        let start = Instant::now();
        let mut improved = false;
        while !self.done() && start.elapsed().as_secs_f64() * 1000.0 < budget_ms {
            improved |= self.iterate();
            self.iterations += 1;
        }
        Progress {
            iterations: self.iterations,
            improved,
            done: self.done(),
            best_cost: Some(self.best().cost().clone()),
        }
    }

    fn iterate(&mut self) -> bool {
        let material_cost = self.local_optimum.as_ref().map_or_else(
            || self.problem.cost().material_cost,
            |solution| solution.cost().material_cost,
        );
        // Alterna entre intentar ahorrar un tablero y mejorar el esquema con los mismos tableros.
        let reduction =
            self.iterations % 8 == 0 && self.mat_limit > self.min_sheet_value.unwrap_or(0);
        let mat_limit_budget =
            self.ruin(self.mat_limit as i128 - i128::from(reduction) - material_cost as i128);
        let history_cost = self.history.front().unwrap();
        let max_part_area_excluded =
            self.local_optimum
                .as_ref()
                .map_or(history_cost.part_area_excluded, |solution| {
                    u64::max(
                        history_cost.part_area_excluded,
                        solution.cost().part_area_excluded,
                    )
                });
        Self::recreate(
            mat_limit_budget,
            max_part_area_excluded,
            &mut self.insertion_cache,
            &mut self.problem,
            self.config,
        );

        let cost = self.problem.cost();
        let improves_complete = cost.part_area_excluded == 0
            && self.best_complete.as_ref()
                .is_none_or(|best| self.compare_best(&cost, best.cost()) == Ordering::Less);
        let accepted = improves_complete
            || self.compare_local(&cost, history_cost) != Ordering::Greater
            || self.local_optimum.as_ref().is_none_or(|solution| {
                self.compare_local(&cost, solution.cost()) != Ordering::Greater
            });
        if !accepted {
            self.problem
                .restore_from_problem_solution(self.local_optimum.as_ref().unwrap());
            return false;
        }

        self.update_local(cost.clone());
        let candidate = self.local_optimum.as_ref().unwrap();
        if improves_complete {
            self.best_complete = Some(candidate.clone());
            self.best_incomplete = None;
            if cost.material_cost < self.mat_limit {
                self.mat_limit = cost.material_cost;
                self.history.clear();
                self.history.push_back(self.empty_cost.clone());
            }
            true
        } else if self.best_complete.is_none()
            && self.best_incomplete.as_ref()
                .is_none_or(|best| crate::COST_COMPARATOR(&cost, best.cost()) == Ordering::Less)
        {
            self.best_incomplete = Some(candidate.clone());
            true
        } else {
            false
        }
    }

    /// Con prioridad de desperdicio, entre esquemas con el mismo material gana el que deja
    /// sobrantes más grandes y aprovechables; los cortes solo desempatan.
    fn compare_best(&self, a: &Cost, b: &Cost) -> Ordering {
        if self.config.prioritize_cuts {
            crate::COST_COMPARATOR(a, b)
        } else {
            a.part_area_excluded.cmp(&b.part_area_excluded)
                .then_with(|| a.material_cost.cmp(&b.material_cost))
                .then_with(|| b.leftover_value.total_cmp(&a.leftover_value))
                .then_with(|| crate::COST_COMPARATOR(a, b))
        }
    }

    fn compare_local(&self, a: &Cost, b: &Cost) -> Ordering {
        if self.config.prioritize_cuts {
            crate::COST_COMPARATOR(a, b)
        } else {
            a.part_area_excluded.cmp(&b.part_area_excluded)
                .then_with(|| b.leftover_value.total_cmp(&a.leftover_value))
                .then_with(|| crate::COST_COMPARATOR(a, b))
        }
    }

    fn update_local(&mut self, cost: Cost) {
        self.local_optimum = Some(
            self.problem
                .create_solution(self.local_optimum.take(), Some(cost.clone())),
        );
        self.history.pop_front();
        let previous = self.history.back().unwrap_or(&self.empty_cost);
        let next = if self.compare_local(&cost, previous) == Ordering::Less {
            cost.clone()
        } else {
            previous.clone()
        };
        self.history.resize(self.config.history_length, next);
    }

    fn ruin(&mut self, mut mat_limit_budget: i128) -> i128 {
        // Diverges from the paper (Algorithm 1 samples i ∈ {1, …, 2μ−1}, mean μ):
        // here i ∈ {4, …, 2μ−2}, mean μ + 1, so at least 4 nodes are always removed.
        // Kept as-is to preserve the tuned behaviour, see #13.
        let n_nodes_to_remove = self
            .problem
            .rng()
            .random_range(2..(self.config.avg_nodes_removed - 2) * 2 + 1)
            + 2;

        if mat_limit_budget >= 0 {
            for _i in 0..n_nodes_to_remove {
                //The bias sampler allows us to select a random layout for removing a node, but with a bias towards layouts with a low usage.
                //This is done to preserve 'good' layouts and give 'bad' layouts more opportunity to improve
                let n_layouts = self.problem.layouts().len();
                if n_layouts == 0 {
                    break;
                }
                let mut sampled_layouts: [_; 3] = std::array::from_fn(|_| {
                    let sample_index = self.problem.rng().random_range(0..n_layouts);
                    let layout_index = self.problem.layout_keys()[sample_index];
                    let usage = self.problem.layouts()[layout_index].usage();
                    (
                        layout_index,
                        NotNan::new(usage).expect("layout usage is NaN"),
                    )
                });
                sampled_layouts.sort_by(|a, b| a.1.cmp(&b.1));
                let sample = self.problem.rng().random::<f64>();
                let layout_index = sampled_layouts[match sample {
                    sample if sample <= 0.625 => 0,
                    sample if sample <= 0.875 => 1,
                    _ => 2,
                }]
                .0;

                let selected_node = self.problem.choose_removable_node(layout_index);

                let removed_sheet_value = self
                    .problem
                    .remove_node(selected_node, LayoutIndex::Existing(layout_index));
                if let Some(removed_sheet_value) = removed_sheet_value {
                    mat_limit_budget += removed_sheet_value as i128;
                }
            }
        } else {
            while mat_limit_budget < 0 {
                //Search the lowest usage layout
                let min_usage_layout_index = self
                    .problem
                    .layouts()
                    .iter()
                    .map(|(i, l)| (i, l.usage()))
                    .min_by(|(_, a), (_, b)| a.partial_cmp(b).unwrap())
                    .map(|(i, _)| i);

                let Some(min_usage_layout_index) = min_usage_layout_index else {
                    break; // no existing layouts
                };
                let top_node = *self.problem.layouts()[min_usage_layout_index].top_node_index();

                // Release it and update mat_limit_exceedance.
                let removed_sheet_value = self
                    .problem
                    .remove_node(top_node, LayoutIndex::Existing(min_usage_layout_index))
                    .expect("top node should remove entire layout");
                mat_limit_budget += removed_sheet_value as i128;
            }
        }
        mat_limit_budget
    }

    fn recreate(
        mut mat_limit_budget: i128,
        max_part_area_excluded: u64,
        insertion_option_cache: &mut InsertionOptionCache<'a>,
        problem: &mut Problem<'a>,
        config: &Config,
    ) {
        let mut parttypes_to_consider: Vec<&PartType> = problem
            .parttype_qtys()
            .iter()
            .enumerate()
            .filter(|(_i, q)| **q > 0)
            .map(|(i, _q)| -> &PartType { problem.instance().parttype(i) })
            .collect();

        insertion_option_cache.clear();
        let mut part_area_not_included: u64 = 0;

        //Iterate all layouts which should be considered during this recreate iteration
        let layouts_to_consider = problem
            .layouts()
            .iter()
            .map(|(i, l)| (LayoutIndex::Existing(i), l))
            .chain(
                problem
                    .empty_layouts()
                    .iter()
                    .enumerate()
                    .filter(|(_, l)| problem.sheettype_qtys()[l.sheettype().id] > 0)
                    .map(|(i, l)| (LayoutIndex::empty(i), l)),
            );

        //Generate insertion options for all relevant parttypes and layouts
        insertion_option_cache.add_for_parttypes(&parttypes_to_consider, layouts_to_consider);
        debug_assert!(assertions::insertion_option_cache_is_valid(
            problem,
            insertion_option_cache,
            &parttypes_to_consider
        ));

        let mut existing_layout_blueprints = Vec::new();
        let mut new_layout_blueprints = Vec::new();
        let mut parttype_indices = Vec::new();
        while !parttypes_to_consider.is_empty() && part_area_not_included <= max_part_area_excluded
        {
            existing_layout_blueprints.clear();
            new_layout_blueprints.clear();

            let elected_parttype = Self::select_next_parttype(
                &parttypes_to_consider,
                insertion_option_cache,
                &mut parttype_indices,
                problem.rng(),
                config,
            );
            let elected_blueprint = Self::select_insertion_blueprint(
                elected_parttype,
                insertion_option_cache,
                mat_limit_budget,
                problem,
                config,
                &mut existing_layout_blueprints,
                &mut new_layout_blueprints,
            );

            if let Some(elected_blueprint) = elected_blueprint.as_ref() {
                let cache_updates = problem.implement_insertion_blueprint(elected_blueprint);
                if problem.parttype_qtys()[elected_parttype.id()] == 0 {
                    parttypes_to_consider.retain(|pt| pt.id() != elected_parttype.id());
                }
                insertion_option_cache.update_cache(
                    &cache_updates,
                    &parttypes_to_consider,
                    problem,
                );

                if let LayoutIndex::Empty(index) = elected_blueprint.layout_index() {
                    //update mat_limit_budget
                    let empty_layout = &problem.empty_layouts()[*index as usize];
                    mat_limit_budget -= empty_layout.sheettype().value as i128;
                    let sheettype_id = empty_layout.sheettype().id;

                    if problem.sheettype_qtys()[sheettype_id] == 0 {
                        //There is no more stock left of this sheettype, remove all empty layouts with this sheettype from the cache
                        for (i, layout) in problem
                            .empty_layouts()
                            .iter()
                            .enumerate()
                            .filter(|(_, layout)| layout.sheettype().id == sheettype_id)
                        {
                            insertion_option_cache
                                .remove_all_for_layout(&LayoutIndex::empty(i), layout);
                        }
                    }
                }
                if insertion_option_cache.is_empty() {
                    break;
                }

                debug_assert!(
                    assertions::insertion_option_cache_is_valid(
                        problem,
                        insertion_option_cache,
                        &parttypes_to_consider
                    ),
                    "{:#?}\n{:#?}",
                    elected_blueprint,
                    cache_updates
                );
            } else {
                //if there is no insertion blueprint, the part cannot be added to the problem
                part_area_not_included +=
                    problem.parttype_qtys()[elected_parttype.id()] as u64 * elected_parttype.area();

                parttypes_to_consider.retain(|pt| pt.id() != elected_parttype.id());

                debug_assert!(
                    assertions::insertion_option_cache_is_valid(
                        problem,
                        insertion_option_cache,
                        &parttypes_to_consider
                    ),
                    "{:#?}",
                    elected_blueprint
                );
            }
        }
    }

    fn select_next_parttype(
        parttypes: &[&'a PartType],
        insertion_option_cache: &InsertionOptionCache<'a>,
        indices: &mut Vec<usize>,
        rand: &mut SmallRng,
        config: &Config,
    ) -> &'a PartType {
        indices.clear();
        indices.extend(0..parttypes.len());
        indices.shuffle(rand);

        let n_options = indices.iter().map(|i| {
            let parttype = parttypes[*i];
            insertion_option_cache.count_for_parttype(parttype)
        });

        let blink = blink::select_lowest_entry(n_options, config.blink_rate, rand);
        let parttype_index = indices[blink];
        parttypes[parttype_index]
    }

    fn select_insertion_blueprint(
        parttype: &'a PartType,
        insertion_option_cache: &InsertionOptionCache<'a>,
        mat_limit_budget: i128,
        problem: &mut Problem,
        config: &Config,
        existing_layout_blueprints: &mut Vec<InsertionBlueprint<'a>>,
        new_layout_blueprints: &mut Vec<InsertionBlueprint<'a>>,
    ) -> Option<InsertionBlueprint<'a>> {
        for option in insertion_option_cache.options_for_parttype(parttype) {
            if existing_layout_blueprints.len() > 20 {
                break; //enough blueprints to consider
            }

            if let LayoutIndex::Existing(_) = option.layout_index() {
                option.append_blueprints(problem, existing_layout_blueprints);
            }
        }

        if !existing_layout_blueprints.is_empty() {
            existing_layout_blueprints.sort_by(|a, b| crate::COST_COMPARATOR(a.cost(), b.cost()));
            let selected_blinked_index = blink::select_lowest_in_range(
                0..existing_layout_blueprints.len(),
                config.blink_rate,
                problem.rng(),
            );
            return Some(existing_layout_blueprints.swap_remove(selected_blinked_index));
        }

        for option in insertion_option_cache.options_for_parttype(parttype) {
            if let LayoutIndex::Empty(i) = option.layout_index() {
                if mat_limit_budget
                    >= problem.empty_layouts()[*i as usize].sheettype().value as i128
                {
                    option.append_blueprints(problem, new_layout_blueprints);
                }
            }
        }

        if new_layout_blueprints.is_empty() {
            return None;
        }

        let selected_index = problem.rng().random_range(0..new_layout_blueprints.len());
        Some(new_layout_blueprints.swap_remove(selected_index))
    }
}

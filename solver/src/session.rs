use self_cell::self_cell;
use web_time::Instant;

use crate::io::json_format::{JsonInstance, JsonSolution};
use crate::io::parser::{generate_instance, generate_json_solution};
use crate::optimization::config::Config;
use crate::optimization::gdrr::{Progress, Search};
use crate::optimization::instance::Instance;

struct Input {
    instance: Instance,
    config: Config,
}

// Mantiene vivas las referencias a los tipos de pieza y tablero durante toda la búsqueda.
self_cell! {
    struct OwnedSearch {
        owner: Input,

        #[covariant]
        dependent: Search,
    }
}

pub struct Session {
    input_json: JsonInstance,
    search: OwnedSearch,
    started: Instant,
}

impl Session {
    pub fn new(mut input_json: JsonInstance, config: Config) -> Result<Self, String> {
        config.validate()?;
        let instance = generate_instance(&mut input_json, &config)?;
        Ok(Self {
            input_json,
            search: OwnedSearch::new(Input { instance, config }, |input| {
                Search::new(&input.instance, &input.config)
            }),
            started: Instant::now(),
        })
    }

    pub fn step(&mut self, budget_ms: f64) -> Progress {
        let remaining_ms = self
            .search
            .borrow_owner()
            .config
            .max_run_time
            .map_or(f64::INFINITY, |seconds| {
                seconds as f64 * 1000.0 - self.started.elapsed().as_secs_f64() * 1000.0
            });
        let mut progress = self
            .search
            .with_dependent_mut(|_, search| search.step(budget_ms.min(remaining_ms)));
        progress.done |= self
            .search
            .borrow_owner()
            .config
            .max_run_time
            .is_some_and(|seconds| self.started.elapsed().as_secs_f64() >= seconds as f64);
        progress
    }

    pub fn best(&self, config_path: &str) -> JsonSolution {
        generate_json_solution(
            &self.input_json,
            self.search.borrow_dependent().best(),
            self.started.elapsed().as_millis() as usize,
            config_path,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn step_preserves_incomplete_solution_and_iteration_limit() {
        let instance = serde_json::from_str(
            r#"{
                "Name":"Piezas con veta",
                "Objects":[
                    {"Length":10,"Height":30,"Stock":1,"Cost":1},
                    {"Length":30,"Height":10,"Stock":1,"Cost":1}
                ],
                "Items":[
                    {"Length":30,"Height":10,"Demand":3,"Value":1,
                     "RotationByObject":["Rotated","Fixed"]}
                ]
            }"#,
        )
        .unwrap();
        let config = Config {
            random_seed: Some(7),
            max_rr_iterations: Some(100),
            ..Config::default()
        };
        let mut session = Session::new(instance, config).unwrap();

        assert_eq!(session.step(0.0).iterations, 0);
        let mut result = session.step(50.0);
        assert!(result.improved);
        while !result.done {
            result = session.step(50.0);
        }
        assert_eq!(result.iterations, 100);
        assert_eq!(result.best_cost.unwrap().part_area_excluded, 300);
        assert_eq!(session.best("").cutting_patterns.len(), 2);

        let stopped = session.step(50.0);
        assert!(!stopped.improved);
        assert!(stopped.done);
        assert_eq!(stopped.iterations, 100);
    }
}

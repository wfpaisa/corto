use itertools::Itertools;

use crate::core::entities::layout::Layout;
use crate::core::entities::node::NodeKey;
use crate::core::entities::parttype::PartType;
use crate::core::entities::sheettype::SheetType;
use crate::core::orientation::Orientation;
use crate::core::rotation::Rotation;
use crate::io::json_format::{
    JsonCP, JsonCPNode, JsonCPNodeType, JsonInstance, JsonOrientation, JsonSheetRotation,
    JsonSolution, JsonSolutionStats,
};
use crate::optimization::config::{Config, SheetValuationMode};
use crate::optimization::instance::Instance;
use crate::optimization::solutions::problem_solution::ProblemSolution;
use crate::optimization::solutions::solution::Solution;

pub fn generate_instance(
    json_instance: &mut JsonInstance,
    config: &Config,
) -> Result<Instance, String> {
    let mut part_area = 0_u64;
    let mut part_count = 0_usize;
    let mut parts = Vec::new();
    for (part_id, part) in json_instance.parttypes.iter_mut().enumerate() {
        let area = checked_area(part.length, part.height)?;
        part_area = area
            .checked_mul(part.demand as u64)
            .and_then(|area| part_area.checked_add(area))
            .ok_or("El área total de las piezas excede el límite del solver.")?;
        part_count = part_count
            .checked_add(part.demand)
            .ok_or("La cantidad total de piezas excede el límite del solver.")?;
        if !part.rotation_by_object.is_empty()
            && part.rotation_by_object.len() != json_instance.sheettypes.len()
        {
            return Err("Indica una restricción de rotación por tipo de tablero.".into());
        }

        part.reference = Some(part_id);
        let parttype = PartType::new(
            part_id,
            part.length,
            part.height,
            part.rotation.map(|_| Rotation::Default),
        )
        .with_sheet_rotations(
            part.rotation_by_object
                .iter()
                .map(|rotation| {
                    rotation.map(|rotation| match rotation {
                        JsonSheetRotation::Fixed => Rotation::Default,
                        JsonSheetRotation::Rotated => Rotation::Rotated,
                    })
                })
                .collect(),
        );
        parts.push((parttype, part.demand));
    }

    let mut total_value = 0_u64;
    let mut total_sheet_area = 0_u64;
    let mut total_leftover_value = 0.0;
    let mut sheets = Vec::new();
    for (sheet_id, sheet) in json_instance.sheettypes.iter_mut().enumerate() {
        let area = checked_area(sheet.length, sheet.height)?;
        let value = match config.sheet_valuation_mode {
            SheetValuationMode::Area => area,
            SheetValuationMode::Cost => sheet.cost,
        };
        if value == 0 {
            return Err("El costo de un tipo de tablero debe ser mayor que cero.".into());
        }

        // Una solución nunca usa más tableros que piezas. Conservamos la semántica de stock ilimitado.
        let stock = sheet.stock.unwrap_or(part_count).min(part_count);
        total_value = accumulate_stock(total_value, value, stock)?;
        total_sheet_area = accumulate_stock(total_sheet_area, area, stock)?;
        total_leftover_value +=
            (area as f64).powf(config.leftover_valuation_power.max(1.0)) * stock.max(1) as f64;
        if !total_leftover_value.is_finite() {
            return Err("El valor de los sobrantes excede el límite del solver.".into());
        }
        sheet.reference = Some(sheet_id);
        sheets.push((
            SheetType::new(
                sheet_id,
                sheet.length,
                sheet.height,
                value,
                None,
                config.max_stages.unwrap_or(u8::MAX),
            ),
            stock,
        ));
    }

    Ok(Instance::new(parts, sheets))
}

fn checked_area(length: u64, height: u64) -> Result<u64, String> {
    length
        .checked_mul(height)
        .filter(|area| *area > 0)
        .ok_or_else(|| {
            "Las dimensiones deben ser positivas y su área debe caber en el solver.".into()
        })
}

fn accumulate_stock(total: u64, value: u64, stock: usize) -> Result<u64, String> {
    value
        .checked_mul(stock as u64)
        .and_then(|value| total.checked_add(value))
        .filter(|total| *total < u64::MAX)
        .ok_or_else(|| {
            "Las dimensiones, el costo o la cantidad de los tableros exceden el límite del solver."
                .into()
        })
}

pub fn generate_json_solution(
    instance: &JsonInstance,
    solution: &ProblemSolution,
    run_time_ms: usize,
    config_path: &str,
) -> JsonSolution {
    let cutting_patterns = solution
        .layouts()
        .values()
        .sorted_by(|a, b| b.usage().total_cmp(&a.usage()))
        .map(|layout| JsonCP {
            object: layout.sheettype().id,
            usage: layout.usage(),
            root: convert_node(layout, *layout.top_node_index()),
        })
        .collect();

    JsonSolution {
        name: instance.name.clone(),
        sheettypes: instance.sheettypes.clone(),
        parttypes: instance.parttypes.clone(),
        cutting_patterns,
        statistics: JsonSolutionStats {
            usage_pct: if solution.n_layouts() == 0 {
                0.0
            } else {
                (solution.usage() * 100.0) as f32
            },
            part_area_included_pct: if instance.parttypes.iter().all(|part| part.demand == 0) {
                100.0
            } else {
                (solution.cost().part_area_fraction_included() * 100.0) as f32
            },
            n_objects_used: solution.n_layouts(),
            material_cost: solution.cost().material_cost,
            run_time_ms,
            config_path: config_path.into(),
        },
    }
}

fn convert_node(layout: &Layout, index: NodeKey) -> JsonCPNode {
    let node = &layout.nodes()[index];
    // El recorte final puede ser más estrecho que el disco.
    let children: Vec<_> = node
        .children(layout.nodes())
        .filter(|child| layout.nodes()[*child].area() > 0)
        .sorted_by_key(|child| layout.nodes()[*child].is_empty())
        .map(|child| convert_node(layout, child))
        .collect();
    let item = node.parttype().map(PartType::id);
    let (node_type, orientation) = if item.is_some() {
        (JsonCPNodeType::Item, None)
    } else if children.is_empty() {
        (JsonCPNodeType::Leftover, None)
    } else {
        let orientation = match node.next_cut_orient() {
            Orientation::Horizontal => JsonOrientation::H,
            Orientation::Vertical => JsonOrientation::V,
        };
        (JsonCPNodeType::Structure, Some(orientation))
    };

    JsonCPNode {
        length: node.width(),
        height: node.height(),
        orientation,
        node_type,
        item,
        children,
    }
}

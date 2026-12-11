use std::cmp::Ordering;
use crate::core::cost::Cost;

pub mod util;
pub mod io;
pub mod optimization;
pub mod core;


pub mod session;

#[cfg(all(target_arch = "wasm32", feature = "wasm"))]
mod wasm;
// Con igual cantidad de cortes, restar el disco a cada longitud no cambia el orden.
pub const COST_COMPARATOR: fn(&Cost, &Cost) -> Ordering = |a, b| {
    a.part_area_excluded.cmp(&b.part_area_excluded)
        .then_with(|| a.material_cost.cmp(&b.material_cost))
        .then_with(|| a.cuts.cmp(&b.cuts))
        .then_with(|| a.cut_length.cmp(&b.cut_length))
        .then_with(|| b.leftover_value.total_cmp(&a.leftover_value))
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cost_comparator_orders_by_excluded_area_then_leftover_value() {
        let cost = |excluded, leftover| Cost::new(0, leftover, excluded, 0);
        assert_eq!(COST_COMPARATOR(&cost(0, 1.0), &cost(1, 1e30)), Ordering::Less);
        assert_eq!(COST_COMPARATOR(&cost(1, 2.0), &cost(1, 1.0)), Ordering::Less);
        assert_eq!(COST_COMPARATOR(&cost(1, 1.0), &cost(1, 1.0)), Ordering::Equal);
    }

    #[test]
    fn cost_comparator_does_not_panic_on_nan() {
        let nan = Cost::new(0, f64::NAN, 0, 0);
        let finite = Cost::new(0, 1.0, 0, 0);
        let _ = COST_COMPARATOR(&nan, &finite);
    }
}

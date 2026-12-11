use serde::{Deserialize, Serialize};

/// Contains all the configurable parameters of the algorithm

#[derive(Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Config {
    pub avg_nodes_removed: usize,
    pub blink_rate: f32,
    pub max_run_time: Option<usize>,
    #[serde(rename = "maxRRIterations")]
    pub max_rr_iterations: Option<usize>,
    pub random_seed: Option<u64>,
    pub leftover_valuation_power: f64,
    pub history_length: usize,
    pub sheet_valuation_mode: SheetValuationMode,
    pub max_stages: Option<u8>,
    pub prioritize_cuts: bool,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SheetValuationMode {
    Area,
    Cost,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            avg_nodes_removed: 6,
            blink_rate: 0.01,
            max_run_time: None,
            max_rr_iterations: None,
            random_seed: None,
            leftover_valuation_power: 2.0,
            history_length: 500,
            sheet_valuation_mode: SheetValuationMode::Area,
            max_stages: None,
            prioritize_cuts: false,
        }
    }
}

impl Config {
    /// Rejects parameter values that would make the algorithm panic.
    pub fn validate(&self) -> Result<(), String> {
        if !(self.leftover_valuation_power.is_finite() && self.leftover_valuation_power > 0.0) {
            return Err(format!(
                "leftoverValuationPower debe ser un número finito mayor que cero (valor: {}).",
                self.leftover_valuation_power
            ));
        }
        if !(3..=usize::MAX / 2).contains(&self.avg_nodes_removed) {
            return Err("avgNodesRemoved está fuera del rango válido (mínimo: 3).".into());
        }
        if !(0.0..=1.0).contains(&self.blink_rate) {
            return Err("blinkRate debe estar entre 0 y 1.".into());
        }
        if self.max_stages == Some(0) {
            return Err("El máximo de etapas debe ser mayor que cero.".into());
        }
        if self.history_length == 0 {
            return Err("historyLength debe ser mayor que cero.".to_string());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> Config {
        serde_json::from_str("{}").unwrap()
    }

    #[test]
    fn default_config_is_valid() {
        assert_eq!(config().validate(), Ok(()));
    }

    #[test]
    fn invalid_values_are_rejected() {
        let invalid: [fn(&mut Config); 5] = [
            |c| c.leftover_valuation_power = -1.0,
            |c| c.leftover_valuation_power = 0.0,
            |c| c.leftover_valuation_power = f64::NAN,
            |c| c.avg_nodes_removed = 2,
            |c| c.history_length = 0,
        ];
        for modify in invalid {
            let mut c = config();
            modify(&mut c);
            assert!(c.validate().is_err());
        }
    }
}

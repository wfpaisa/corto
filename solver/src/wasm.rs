use wasm_bindgen::prelude::*;

use crate::session::Session;

#[wasm_bindgen(typescript_custom_section)]
const TYPES: &str = r#"
export interface SolverProgress {
    iterations: number;
    improved: boolean;
    done: boolean;
    bestCost?: {
        materialCost: number;
        leftoverValue: number;
        partAreaExcluded: number;
        partAreaIncluded: number;
    };
}
"#;

#[wasm_bindgen]
pub struct Solver(Session);

#[wasm_bindgen]
impl Solver {
    #[wasm_bindgen(constructor)]
    pub fn new(instance_json: &str, config_json: &str) -> Result<Solver, JsError> {
        let instance = serde_json::from_str(instance_json)
            .map_err(|err| JsError::new(&format!("Instancia de corte inválida ({err}).")))?;
        let config = serde_json::from_str(config_json)
            .map_err(|err| JsError::new(&format!("Configuración del solver inválida ({err}).")))?;
        Session::new(instance, config)
            .map(Solver)
            .map_err(|err| JsError::new(&err))
    }

    #[wasm_bindgen(unchecked_return_type = "SolverProgress")]
    pub fn step(&mut self, budget_ms: f64) -> Result<JsValue, JsError> {
        if !budget_ms.is_finite() || budget_ms < 0.0 {
            return Err(JsError::new(
                "El presupuesto de tiempo debe ser un número finito no negativo.",
            ));
        }
        serde_wasm_bindgen::to_value(&self.0.step(budget_ms))
            .map_err(|err| JsError::new(&err.to_string()))
    }

    pub fn best(&self) -> Result<Option<String>, JsError> {
        serde_json::to_string(&self.0.best(""))
            .map(Some)
            .map_err(|err| JsError::new(&err.to_string()))
    }
}

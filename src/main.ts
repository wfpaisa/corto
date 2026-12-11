import { mount } from "svelte";
import { initializeProject } from "./lib/url/sync.svelte";
import App from "./App.svelte";
import "./styles/components.css";

const target = document.getElementById("app");
if (!target) throw new Error("Falta el contenedor de la aplicación.");

void initializeProject().then(() => mount(App, { target }));

import React from "react";
import { createRoot } from "react-dom/client";
import Pay from "./Pay.jsx";
import Overlay from "./Overlay.jsx";
import Admin from "./Admin.jsx";
import "./index.css";

const path = window.location.pathname.replace(/\/$/, "");
const Page = path === "/overlay" ? Overlay : path === "/admin" ? Admin : Pay;
createRoot(document.getElementById("root")).render(<Page />);

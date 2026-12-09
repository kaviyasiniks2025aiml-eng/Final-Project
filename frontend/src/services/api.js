import axios from "axios";
export const API = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5001/api" });
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5001";
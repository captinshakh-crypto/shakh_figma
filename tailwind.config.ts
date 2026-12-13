import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        shakh: { orange: "#FF7900", blue: "#38A9F5", ink: "#142B45", mist: "#F3F7FB" }
      },
      boxShadow: { soft: "0 14px 40px rgba(20,43,59,.08)" }
    }
  },
  plugins: []
};
export default config;
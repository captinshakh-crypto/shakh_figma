import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        shakh: { orange: "#FF6B00", blue: "#172554", ink: "#0F172A", mist: "#F8FAFC" }
      },
      boxShadow: { soft: "0 14px 40px rgba(20,43,59,.08)" }
    }
  },
  plugins: []
};
export default config;
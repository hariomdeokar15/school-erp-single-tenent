import React from "react";
import "../index.css";
import "../lib/i18n";
import { QueryProvider } from "./providers/QueryProvider";
import { AppRoutes } from "./routes";
import { ToastProvider } from "../features/shared/ToastProvider";

export const App: React.FC = () => {
  return (
    <QueryProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </QueryProvider>
  );
};

export default App;

import "../css/app.css";

import { createRoot } from "react-dom/client";
import { createInertiaApp } from "@inertiajs/react";

createInertiaApp({
    resolve: (name) => {
        const pages = import.meta.glob("./Pages/**/*.jsx", { eager: true });
        return pages[`./Pages/${name}.jsx`];
    },
    defaults: {
        prefetch: {
            cacheFor: "20s",
            hoverDelay: 65,
        },
    },
    progress: {
        delay: 150,
        color: "#54634C",
        showSpinner: false,
    },
    setup({ el, App, props }) {
        createRoot(el).render(<App {...props} />);
    },
});

import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  Object.assign(process.env, env);

  return {
    server: {
      host: "::",
      port: 8080,
    },
    plugins: [
      react(),
      {
        name: "local-api-sync",
        configureServer(server) {
          server.middlewares.use("/api/sync-upcoming-hackathons", async (req, res, next) => {
            try {
              const mod = await server.ssrLoadModule("/api/sync-upcoming-hackathons.ts");
              const wrappedRes = {
                status(code: number) {
                  res.statusCode = code;
                  return wrappedRes;
                },
                json(payload: unknown) {
                  res.setHeader("Content-Type", "application/json");
                  res.end(JSON.stringify(payload));
                },
              };
              await mod.default(req, wrappedRes);
            } catch (err) {
              next(err);
            }
          });
        },
      },
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});

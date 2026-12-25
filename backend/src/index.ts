import { app } from "./app";

export { app };

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}

import express from "express";

export const app = express();

app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}

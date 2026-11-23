import { auth } from './auth.js'
import cors from "cors";
import express from "express";

export const app = express();

app.disable("x-powered-by");
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  }),
);
app.use(express.json());

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use('/api/auth', auth)

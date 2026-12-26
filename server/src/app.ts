import { auth } from './auth.js'
import { transactions } from './transactions.js'
import cors from "cors";
import express from "express";

export const app = express();

app.disable("x-powered-by");
// TODO vor dem Deployment: Hinter einem Reverse-Proxy `app.set("trust proxy", n)` setzen, sonst teilen sich alle Nutzer ein Rate-Limit (siehe README).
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
app.use('/api/transactions', transactions)

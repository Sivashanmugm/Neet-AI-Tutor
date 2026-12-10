import express from "express";

import {
  getPerformance,
} from "../controllers/performance.controller.js";

const router = express.Router();

router.get("/", getPerformance);

export default router;
import express from "express";

import {
  generateTest,
  getTests,
  getTestById,
  submitTest,
} from "../controllers/test.controller.js";

const router = express.Router();

router.post("/generate", generateTest);

router.get("/", getTests);

router.post("/:id/submit", submitTest);

router.get("/:id", getTestById);

export default router;
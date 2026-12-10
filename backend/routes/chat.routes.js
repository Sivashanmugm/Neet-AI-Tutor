
import express from "express";

import {
  chatWithTutor,
  getConversations,
  getConversationMessages,
} from "../controllers/chat.controller.js";

const router = express.Router();

// Create chat and generate AI response
router.post("/", chatWithTutor);

// Retrieve all saved conversations
router.get("/conversations", getConversations);

// Retrieve messages from one conversation
router.get("/conversations/:id", getConversationMessages);

export default router;

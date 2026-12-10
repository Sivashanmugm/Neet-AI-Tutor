
import openrouter from "../config/openrouter.js";
import pool from "../config/db.js";

const SYSTEM_PROMPT = `
You are a friendly and accurate NEET preparation tutor.

Subjects:
- Physics
- Chemistry
- Biology

Teaching rules:
1. Use simple English.
2. Explain difficult concepts step by step.
3. Give one practical real-life example.
4. Highlight important NEET examination points.
5. Explain scientific terms simply.
6. Never invent scientific facts.
7. Keep explanations concise and easy to understand.

Response format:

1. Simple Explanation
2. How It Works
3. Practical Example
4. NEET Important Points
5. One MCQ with four options.

Do not reveal the MCQ answer until the student attempts it.
Avoid unnecessary introductions and lengthy paragraphs.

For mathematical expressions, use LaTeX:
- Inline: \\( F = ma \\)
- Display: $$ F = ma $$

`;

const VALID_SUBJECTS = ["Biology", "Physics", "Chemistry"];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// CREATE CHAT AND SAVE MESSAGES
export const chatWithTutor = async (req, res) => {
  const startTime = Date.now();

  try {
    const { question, conversationId } = req.body;

    const subject = VALID_SUBJECTS.includes(req.body.subject)
      ? req.body.subject
      : "Biology";

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid question.",
      });
    }

    if (conversationId && !UUID_REGEX.test(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID.",
      });
    }

    const cleanQuestion = question.trim();

    let activeConversationId = conversationId;

    // Create a new conversation if one does not exist
    if (!activeConversationId) {
      const title =
        cleanQuestion.length > 60
          ? cleanQuestion.substring(0, 57) + "..."
          : cleanQuestion;

      const newConversation = await pool.query(
        `INSERT INTO conversations (title, subject)
         VALUES ($1, $2)
         RETURNING id`,
        [title, subject]
      );

      activeConversationId = newConversation.rows[0].id;
    } else {
      // Verify that the conversation exists
      const existingConversation = await pool.query(
        `SELECT id FROM conversations WHERE id = $1`,
        [activeConversationId]
      );

      if (existingConversation.rowCount === 0) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }
    }

    // Retrieve previous messages BEFORE saving the new question
    const previousMessages = await pool.query(
      `SELECT role, content
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at DESC
       LIMIT 6`,
      [activeConversationId]
    );

    const recentHistory = previousMessages.rows.reverse();

    // Save student's question
    await pool.query(
      `INSERT INTO messages (conversation_id, role, content)
       VALUES ($1, $2, $3)`,
      [activeConversationId, "user", cleanQuestion]
    );

    // Prepare conversation context
    const messages = [
      {
        role: "system",
        content: SYSTEM_PROMPT,
      },
      ...recentHistory,
      {
        role: "user",
        content: `Subject: ${subject}\nQuestion: ${cleanQuestion}`,
      },
    ];

    // Generate AI response
    const response = await openrouter.chat.send({
      chatRequest: {
        model: process.env.OPENROUTER_MODEL || "openrouter/free",
        messages,
        temperature: 0.3,
        max_tokens: 1500,
      },
    });

    const answer =
      response.choices?.[0]?.message?.content;

    if (!answer || typeof answer !== "string") {
      throw new Error("Empty response received from OpenRouter.");
    }

    // Save AI response
    await pool.query(
      `INSERT INTO messages (conversation_id, role, content)
       VALUES ($1, $2, $3)`,
      [activeConversationId, "assistant", answer]
    );

    // Update conversation activity
    await pool.query(
      `UPDATE conversations
       SET updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [activeConversationId]
    );

    const responseTime = Date.now() - startTime;

    console.log(`AI Response Time: ${responseTime} ms`);
    console.log(`Saved conversation: ${activeConversationId}`);

    return res.status(200).json({
      success: true,
      conversationId: activeConversationId,
      question: cleanQuestion,
      answer,
      responseTime: `${responseTime} ms`,
      model: response.model,
    });
  } catch (error) {
    console.error("Chat Controller Error:", error);

    return res.status(502).json({
      success: false,
      message: "Unable to generate or save the AI response.",
    });
  }
};

// GET ALL SAVED CONVERSATIONS
export const getConversations = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, title, subject, created_at, updated_at
       FROM conversations
       ORDER BY updated_at DESC`
    );

    return res.status(200).json({
      success: true,
      conversations: result.rows,
    });
  } catch (error) {
    console.error("Get Conversations Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve conversations.",
    });
  }
};

// GET MESSAGES FROM A PARTICULAR CONVERSATION
export const getConversationMessages = async (req, res) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID.",
      });
    }

    const conversation = await pool.query(
      `SELECT id, title, subject
       FROM conversations
       WHERE id = $1`,
      [id]
    );

    if (conversation.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    const result = await pool.query(
      `SELECT id, role, content, created_at
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC, id ASC`,
      [id]
    );

    return res.status(200).json({
      success: true,
      conversation: conversation.rows[0],
      messages: result.rows,
    });
  } catch (error) {
    console.error("Get Conversation Messages Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve conversation messages.",
    });
  }
};

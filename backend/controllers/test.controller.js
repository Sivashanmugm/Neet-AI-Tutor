import "dotenv/config";
import pool from "../config/db.js";

// =====================================================
// CONFIGURATION
// =====================================================

const VALID_SUBJECTS = ["Physics", "Chemistry", "Biology"];

const QUESTION_COUNT = 30;
const TEST_DURATION = 30;
const PREVIOUS_QUESTION_LIMIT = 30;

const GENERATION_TIMEOUT = 180000;
const GENERATION_RETRIES = 3;
const RETRY_DELAY_MS = 5000;
const RATE_LIMIT_RETRY_DELAY_MS = 40000;
const MAX_OUTPUT_TOKENS = 8000;

const GROQ_MODEL = "openai/gpt-oss-120b";

// =====================================================
// QUESTION GENERATION PROMPT
// =====================================================

function createPrompt(subject, topic, previousQuestions, retryHint = "") {
  return `

You are an expert NEET UG examination paper setter.

Generate EXACTLY 30 original NEET UG questions.

STRICT SUBJECT RESTRICTION:
The selected subject is: ${subject}.

Generate questions ONLY from the selected subject.
Do NOT generate questions from Physics or Chemistry when the selected subject is Biology.
Do NOT generate questions from Biology or Chemistry when the selected subject is Physics.
Do NOT generate questions from Biology or Physics when the selected subject is Chemistry.

Every question, including its statements, options, numerical problems,
and explanation, must belong exclusively to the selected subject.
If a question involves another subject, replace it.

SUBJECT: ${subject}
TOPIC: ${topic}

DIFFICULTY:
Medium-Hard, approximately 6.5 to 7 out of 10.

QUESTION REQUIREMENTS:

1. Strictly follow the NEET UG NCERT syllabus.
2. Test deeper conceptual understanding rather than simple memorization.
3. Include multi-step reasoning and application-based questions.
4. Include questions combining two related NCERT concepts.
5. Include moderate numerical problems in Physics and Physical Chemistry.
6. Include conceptual comparisons, statement-based and assertion-reasoning questions.
7. Biology must test detailed NCERT understanding, processes, examples and conceptual relationships.
8. Chemistry must cover Physical, Organic and Inorganic Chemistry with balanced difficulty.
9. Avoid direct one-line factual questions unless they test an important NCERT concept.
10. Avoid excessively lengthy calculations.
11. Do not create JEE Advanced or Olympiad-level questions.
12. Avoid repeated and nearly identical questions.
13. Make incorrect options plausible and conceptually meaningful.

QUESTION FORMATS:

Include a balanced variety of:
- Assertion and Reason
- Statement-based questions
- Match-the-following questions
- Graph-based questions
- Conceptual and application-based MCQs

FORMAT INSTRUCTIONS:

ASSERTION AND REASON:
Include a clear Assertion and Reason. Use standard NEET assertion-reason options.

STATEMENT:
Provide numbered statements and options representing different combinations.

MATCH THE FOLLOWING:
Provide two labelled columns and four possible matching combinations.

GRAPH:
Describe the graph, axes, units and values or trends clearly enough to answer without an attached image.

MCQ:
Test conceptual understanding and application, not simple memorization.

SUBJECT-SPECIFIC REQUIREMENTS:

Physics:
Include conceptual and moderate numerical questions.

Chemistry:
Balance Physical, Organic and Inorganic Chemistry.

Biology:
Test detailed NCERT processes, examples and conceptual relationships.

GENERAL RULES:

- Every question must have exactly four options: A, B, C and D.
- Only one option must be correct.
- Include a concise but useful explanation.
- Include the relevant NCERT topic.
- Do not generate content outside the NEET UG syllabus.
- Do not repeat previous questions.

PREVIOUS QUESTIONS TO AVOID:

${
  previousQuestions.length
    ? previousQuestions
        .map((q, i) => `${i + 1}. ${q}`)
        .join("\n")
    : "None"
}

OUTPUT FORMAT:

Return ONLY valid JSON.
Do not use Markdown code fences.
Do not add introductory or concluding text.

Use exactly this structure:

{
  "questions": [
    {
      "question": "Complete question text",
      "question_type": "assertion_reason",
      "options": {
        "A": "Option A",
        "B": "Option B",
        "C": "Option C",
        "D": "Option D"
      },
      "correct_answer": "A",
      "explanation": "Concise explanation",
      "topic": "Relevant NCERT topic"
    }
  ]
}

Allowed question_type values:
assertion_reason, statement, match_following, graph, mcq.

Generate exactly 30 questions.
Every question must have four options, one correct answer,
an explanation and an NCERT topic.
${retryHint}
Return valid JSON only.
`;
}

// =====================================================
// HELPER: DELAY
// =====================================================

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// =====================================================
// HELPER: NORMALIZE QUESTION
// =====================================================

function normalizeQuestion(question) {
  return String(question)
    .replace(/^\[[^\]]+\]\s*/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// =====================================================
// HELPER: VALIDATE GENERATED QUESTIONS
// =====================================================

function validateQuestions(questions, previousQuestions = []) {
  if (
    !Array.isArray(questions) ||
    questions.length !== QUESTION_COUNT
  ) {
    throw new Error(
      `Expected ${QUESTION_COUNT} questions but received ${
        questions?.length || 0
      }.`
    );
  }

  const validTypes = [
    "assertion_reason",
    "statement",
    "match_following",
    "graph",
    "mcq",
  ];

  const seen = new Set(previousQuestions.map(normalizeQuestion));

  for (const [index, question] of questions.entries()) {
    const number = index + 1;

    if (
      typeof question.question !== "string" ||
      !question.question.trim()
    ) {
      throw new Error(`Question ${number} has invalid text.`);
    }

    if (!validTypes.includes(question.question_type)) {
      throw new Error(`Question ${number} has an invalid type.`);
    }

    if (
      !question.options ||
      typeof question.options !== "object" ||
      Array.isArray(question.options)
    ) {
      throw new Error(`Question ${number} has invalid options.`);
    }

    const keys = Object.keys(question.options).sort();

    if (
      keys.length !== 4 ||
      !["A", "B", "C", "D"].every(
        (key) =>
          typeof question.options[key] === "string" &&
          question.options[key].trim()
      )
    ) {
      throw new Error(
        `Question ${number} must contain exactly four non-empty options.`
      );
    }

    if (!["A", "B", "C", "D"].includes(question.correct_answer)) {
      throw new Error(
        `Question ${number} has an invalid correct answer.`
      );
    }

    if (
      typeof question.explanation !== "string" ||
      !question.explanation.trim()
    ) {
      throw new Error(
        `Question ${number} is missing its explanation.`
      );
    }

    if (
      typeof question.topic !== "string" ||
      !question.topic.trim()
    ) {
      throw new Error(
        `Question ${number} is missing its NCERT topic.`
      );
    }

    const normalized = normalizeQuestion(question.question);

    if (seen.has(normalized)) {
      throw new Error(
        `Duplicate question detected at question ${number}.`
      );
    }

    seen.add(normalized);
  }

  return true;
}
// =====================================================
// HELPER: GENERATE ALL 30 QUESTIONS USING GROQ
// =====================================================

async function generateQuestions(subject, topic, previousQuestions) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error(
      "Groq API key is missing in backend/.env."
    );
  }

  let retryHint = "";

  for (
    let attempt = 1;
    attempt <= GENERATION_RETRIES;
    attempt++
  ) {
    const controller = new AbortController();
    let timeoutId;

    try {
      console.log(
        `[GROQ GENERATION] Attempt ${attempt}/${GENERATION_RETRIES}`
      );

      timeoutId = setTimeout(
        () => controller.abort(),
        GENERATION_TIMEOUT
      );

      const prompt = createPrompt(
        subject,
        topic,
        previousQuestions,
        retryHint
      );

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: GROQ_MODEL,
            messages: [
              {
                role: "system",
                content:
                  "You are an expert NEET UG question setter. Return exactly the requested JSON structure. Return valid JSON only.",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            response_format: {
              type: "json_object",
            },
            temperature: 0.4,
            max_completion_tokens: MAX_OUTPUT_TOKENS,
            stream: false,
          }),
        }
      );

      clearTimeout(timeoutId);
      timeoutId = null;

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const apiError = new Error(
          data?.error?.message ||
            `Groq returned HTTP ${response.status}.`
        );

        apiError.status = response.status;
        throw apiError;
      }

      const choice = data?.choices?.[0];

      if (!choice) {
        throw new Error("Groq returned no response choice.");
      }

      if (choice.finish_reason === "length") {
        throw new Error(
          "Groq truncated the response because it reached the output token limit."
        );
      }

      if (choice.finish_reason === "error") {
        throw new Error("Groq failed to generate the response.");
      }

      let responseText = choice.message?.content;

      if (Array.isArray(responseText)) {
        responseText = responseText
          .map((item) => item.text || "")
          .join("");
      }

      if (
        typeof responseText !== "string" ||
        !responseText.trim()
      ) {
        throw new Error("Groq returned an empty response.");
      }

      let parsed;

      try {
        parsed = JSON.parse(responseText.trim());
      } catch (error) {
        console.error(
          "[GROQ GENERATION] JSON parsing error:",
          error.message
        );

        console.error(
          "[GROQ GENERATION] Response preview:",
          responseText.substring(0, 1500)
        );

        throw new Error("Groq returned malformed JSON.");
      }

      validateQuestions(parsed.questions, previousQuestions);

      console.log(
        `[GROQ GENERATION] Successfully generated and validated ${QUESTION_COUNT} questions.`
      );

      return parsed.questions;
    } catch (error) {
      if (timeoutId) clearTimeout(timeoutId);

      if (error.name === "AbortError") {
        error.message =
          `Groq generation timed out after ${
            GENERATION_TIMEOUT / 1000
          } seconds.`;
      }

      console.error(
        `[GROQ GENERATION] Attempt ${attempt} failed:`,
        error.message
      );

      if (error.status === 401 || error.status === 403) {
        throw new Error(
          "Groq authentication failed. Check GROQ_API_KEY in backend/.env."
        );
      }

      if (error.status === 429) {
        if (attempt === GENERATION_RETRIES) {
          throw new Error(
            "Groq rate limit persisted after the 40-second retry wait. Please try again later."
          );
        }

        console.warn(
          `[GROQ GENERATION] Rate limit reached. Waiting ${
            RATE_LIMIT_RETRY_DELAY_MS / 1000
          } seconds before retrying.`
        );

        await delay(RATE_LIMIT_RETRY_DELAY_MS);
        continue;
      }

      // If the model returned fewer or more than 30 questions,
      // retry with a stronger instruction rather than failing immediately.
      if (
        error.message?.includes("Expected 30 questions but received")
      ) {
        retryHint =
          "RETRY CORRECTION: Your previous response did not contain exactly 30 questions. This attempt MUST contain exactly 30 complete question objects in the JSON array. Do not stop early. Count the objects before returning the JSON.";
      }

      if (
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408
      ) {
        throw error;
      }

      if (attempt === GENERATION_RETRIES) {
        throw error;
      }

      console.log(
        `[GROQ GENERATION] Retrying in ${
          RETRY_DELAY_MS / 1000
        } seconds...`
      );

      await delay(RETRY_DELAY_MS);
    }
  }

  throw new Error("Groq question generation failed.");
}
// =====================================================
// 1. GENERATE A NEW NEET TEST
// =====================================================

export const generateTest = async (req, res) => {
  let client;
  let transactionStarted = false;

  const startTime = Date.now();

  try {
    const {
      subject,
      topic = "General NEET syllabus",
      questionCount = QUESTION_COUNT,
    } = req.body || {};

    if (!VALID_SUBJECTS.includes(subject)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid subject. Choose Physics, Chemistry or Biology.",
      });
    }

    if (Number(questionCount) !== QUESTION_COUNT) {
      return res.status(400).json({
        success: false,
        message: "Each test must contain exactly 30 questions.",
      });
    }

    console.log(
      `\n[TEST GENERATION] Starting ${subject} Medium-Hard test.`
    );

    // Retrieve previously generated questions for duplicate checking.
    const previousResult = await pool.query(
      `SELECT q.question_text
       FROM questions q
       INNER JOIN tests t ON q.test_id = t.id
       WHERE t.subject = $1
       ORDER BY t.created_at DESC
       LIMIT $2`,
      [subject, PREVIOUS_QUESTION_LIMIT]
    );

    const previousQuestions = previousResult.rows.map(
      (row) => row.question_text
    );

    // One Groq request for all 30 questions.
    const allQuestions = await generateQuestions(
      subject,
      topic,
      previousQuestions
    );

    console.log(
      "[TEST GENERATION] All 30 questions passed validation."
    );

    // Save test and questions in one PostgreSQL transaction.
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const testResult = await client.query(
      `INSERT INTO tests
       (title, subject, total_questions, duration_minutes)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        `${subject} - Medium-Hard NEET Practice Test`,
        subject,
        QUESTION_COUNT,
        TEST_DURATION,
      ]
    );

    const test = testResult.rows[0];

    // Insert all 30 questions.
    for (const question of allQuestions) {
      const questionText = `[${question.question_type
        .replace(/_/g, " ")
        .toUpperCase()}]\n${question.question}`;

      await client.query(
        `INSERT INTO questions
         (
           test_id,
           question_text,
           options,
           correct_answer,
           explanation,
           topic,
           marks,
           negative_marks
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          test.id,
          questionText,
          JSON.stringify(question.options),
          question.correct_answer,
          question.explanation,
          question.topic,
          4,
          1,
        ]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;

    const generationTime = Number(
      ((Date.now() - startTime) / 1000).toFixed(2)
    );

    console.log("\n[TEST GENERATION] SUCCESS");
    console.log(`[TEST GENERATION] Provider: Groq`);
    console.log(`[TEST GENERATION] Subject: ${subject}`);
    console.log(`[TEST GENERATION] Questions: ${QUESTION_COUNT}`);
    console.log(
      `[TEST GENERATION] Time: ${generationTime} seconds`
    );

    return res.status(201).json({
      success: true,
      message: "Medium-Hard NEET test generated successfully.",
      provider: "Groq",
      difficulty: "Medium-Hard",
      question_count: QUESTION_COUNT,
      generation_time_seconds: generationTime,
      marking_scheme: {
        correct: 4,
        incorrect: -1,
        unanswered: 0,
      },
      test,
    });
  } catch (error) {
    if (client && transactionStarted) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error(
      "\n[TEST GENERATION ERROR]",
      error.message
    );

    const message =
      error.message || "Unknown generation error.";

    const isTimeout = message
      .toLowerCase()
      .includes("timed out");

    const isRateLimit = message
      .toLowerCase()
      .includes("rate limit");

    const isTruncation = message
      .toLowerCase()
      .includes("truncated");

    return res.status(
      isTimeout ? 504 : isRateLimit ? 429 : 500
    ).json({
      success: false,
      message: isTimeout
        ? "Groq question generation timed out."
        : isRateLimit
          ? "Groq free-model rate limit reached. Please wait before trying again."
          : isTruncation
            ? "Groq could not fit all 30 questions in one response. The response reached its output token limit."
            : "Unable to generate NEET test.",
      error: message,
    });
  } finally {
    if (client) {
      client.release();
    }
  }
};

// =====================================================
// 2. GET ALL AVAILABLE TESTS
// =====================================================

export const getTests = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         title,
         subject,
         total_questions,
         duration_minutes,
         created_at
       FROM tests
       ORDER BY created_at DESC`
    );

    return res.status(200).json({
      success: true,
      tests: result.rows,
    });
  } catch (error) {
    console.error("Get tests error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve tests.",
      error: error.message,
    });
  }
};

// =====================================================
// 3. GET ONE TEST WITH ITS QUESTIONS
// =====================================================

export const getTestById = async (req, res) => {
  try {
    const { id } = req.params;

    const testResult = await pool.query(
      `SELECT
         id,
         title,
         subject,
         total_questions,
         duration_minutes,
         created_at
       FROM tests
       WHERE id = $1`,
      [id]
    );

    if (testResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Test not found.",
      });
    }

    const test = testResult.rows[0];

    // Do not expose correct answers before submission.
    const questionResult = await pool.query(
      `SELECT
         id,
         question_text,
         options,
         topic,
         marks,
         negative_marks
       FROM questions
       WHERE test_id = $1
       ORDER BY id`,
      [id]
    );

    return res.status(200).json({
      success: true,
      test,
      questions: questionResult.rows,
    });
  } catch (error) {
    console.error("Get test by ID error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve test.",
      error: error.message,
    });
  }
};
// =====================================================
// 4. SUBMIT TEST AND GENERATE DETAILED ANSWER REVIEW
// =====================================================

export const submitTest = async (req, res) => {
  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    const { id } = req.params;

    const {
      answers = {},
      autoSubmit = false,
    } = req.body || {};

    if (
      !answers ||
      typeof answers !== "object" ||
      Array.isArray(answers)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid answers format.",
      });
    }

    // Retrieve questions with correct answers.
    const questionResult = await client.query(
      `SELECT
         id,
         question_text,
         options,
         correct_answer,
         explanation,
         topic,
         marks,
         negative_marks
       FROM questions
       WHERE test_id = $1
       ORDER BY id`,
      [id]
    );

    if (questionResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Test not found or contains no questions.",
      });
    }

    const questions = questionResult.rows;

    const questionMap = new Map(
      questions.map((question) => [
        question.id,
        question,
      ])
    );

    // Validate submitted question IDs and options.
    for (const [questionId, selectedAnswer] of Object.entries(
      answers
    )) {
      if (!questionMap.has(questionId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question ID.",
        });
      }

      if (
        !["A", "B", "C", "D"].includes(selectedAnswer)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid answer option.",
        });
      }
    }

    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    let totalScore = 0;

    const evaluatedAnswers = [];

    // Evaluate every question.
    for (const question of questions) {
      const selectedAnswer = answers[question.id] || null;

      let isCorrect = null;
      let marksAwarded = 0;
      let status = "unanswered";

      const options =
        typeof question.options === "string"
          ? JSON.parse(question.options)
          : question.options;

      if (!selectedAnswer) {
        unansweredCount++;
        status = "unanswered";
      } else if (
        selectedAnswer === question.correct_answer
      ) {
        correctCount++;
        isCorrect = true;
        status = "correct";
        marksAwarded = Number(question.marks ?? 4);
      } else {
        incorrectCount++;
        isCorrect = false;
        status = "incorrect";
        marksAwarded = -Number(
          question.negative_marks ?? 1
        );
      }

      totalScore += marksAwarded;

      evaluatedAnswers.push({
        question_id: question.id,
        question_text: question.question_text,
        options,
        topic: question.topic,
        selected_answer: selectedAnswer,
        correct_answer: question.correct_answer,

        selected_answer_text: selectedAnswer
          ? options[selectedAnswer]
          : null,

        correct_answer_text:
          options[question.correct_answer],

        is_correct: isCorrect,
        status,

        explanation:
          question.explanation ||
          "No explanation available.",

        marks_awarded: marksAwarded,
      });
    }

    const totalQuestions = questions.length;

    const maximumMarks = questions.reduce(
      (sum, question) =>
        sum + Number(question.marks ?? 4),
      0
    );

    const percentage =
      maximumMarks > 0
        ? Number(
            (
              (totalScore / maximumMarks) *
              100
            ).toFixed(2)
          )
        : 0;

    // Save attempt and answers in one transaction.
    await client.query("BEGIN");
    transactionStarted = true;

    const attemptResult = await client.query(
      `INSERT INTO test_attempts
       (
         test_id,
         score,
         correct_count,
         incorrect_count,
         unanswered_count,
         completed_at
       )
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
       RETURNING id, started_at, completed_at`,
      [
        id,
        totalScore,
        correctCount,
        incorrectCount,
        unansweredCount,
      ]
    );

    const attempt = attemptResult.rows[0];

    // Save each student's answer.
    for (const answer of evaluatedAnswers) {
      await client.query(
        `INSERT INTO student_answers
         (
           attempt_id,
           question_id,
           selected_answer,
           is_correct,
           marks_awarded
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          attempt.id,
          answer.question_id,
          answer.selected_answer,
          answer.is_correct,
          answer.marks_awarded,
        ]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      success: true,

      message: autoSubmit
        ? "Test automatically submitted."
        : "Test submitted successfully.",

      result: {
        attempt_id: attempt.id,
        score: totalScore,
        maximum_marks: maximumMarks,
        percentage,
        total_questions: totalQuestions,
        correct_count: correctCount,
        incorrect_count: incorrectCount,
        unanswered_count: unansweredCount,
        started_at: attempt.started_at,
        completed_at: attempt.completed_at,
      },

      review: evaluatedAnswers,
    });
  } catch (error) {
    if (client && transactionStarted) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error("Submit test error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit test.",
      error: error.message,
    });
  } finally {
    if (client) {
      client.release();
    }
  }
};
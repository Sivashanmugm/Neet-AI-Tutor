
import pool from "../config/db.js";

// =====================================================
// GET NEET PERFORMANCE DASHBOARD
// =====================================================

export const getPerformance = async (req, res) => {
  try {
    // 1. Overall performance statistics
    const overallResult = await pool.query(`
      SELECT
        COUNT(ta.id)::INTEGER AS tests_completed,

        COALESCE(
          ROUND(
            AVG(
              CASE
                WHEN t.total_questions > 0
                THEN (ta.score / (t.total_questions * 4.0)) * 100
                ELSE 0
              END
            ), 2
          ), 0
        ) AS average_score,

        COALESCE(SUM(ta.correct_count), 0)::INTEGER
          AS total_correct,

        COALESCE(SUM(ta.incorrect_count), 0)::INTEGER
          AS total_incorrect,

        COALESCE(SUM(ta.unanswered_count), 0)::INTEGER
          AS total_unanswered,

        COALESCE(
          ROUND(
            (
              SUM(ta.correct_count)::NUMERIC /
              NULLIF(
                SUM(ta.correct_count + ta.incorrect_count),
                0
              )
            ) * 100, 2
          ), 0
        ) AS accuracy,

        COALESCE(
          MAX(
            CASE
              WHEN t.total_questions > 0
              THEN (ta.score / (t.total_questions * 4.0)) * 100
              ELSE 0
            END
          ), 0
        ) AS best_score

      FROM test_attempts ta
      INNER JOIN tests t ON t.id = ta.test_id
      WHERE ta.completed_at IS NOT NULL
    `);

    // 2. Subject-wise performance
    const subjectResult = await pool.query(`
      SELECT
        t.subject,

        COUNT(ta.id)::INTEGER AS tests_completed,

        COALESCE(
          ROUND(AVG(
            CASE
              WHEN t.total_questions > 0
              THEN (ta.score / (t.total_questions * 4.0)) * 100
              ELSE 0
            END
          ), 2), 0
        ) AS average_score,

        COALESCE(SUM(ta.correct_count), 0)::INTEGER
          AS correct_answers,

        COALESCE(SUM(ta.incorrect_count), 0)::INTEGER
          AS incorrect_answers,

        COALESCE(SUM(ta.unanswered_count), 0)::INTEGER
          AS unanswered_answers,

        COALESCE(
          ROUND(
            (
              SUM(ta.correct_count)::NUMERIC /
              NULLIF(
                SUM(ta.correct_count + ta.incorrect_count),
                0
              )
            ) * 100, 2
          ), 0
        ) AS accuracy

      FROM test_attempts ta
      INNER JOIN tests t ON t.id = ta.test_id
      WHERE ta.completed_at IS NOT NULL
      GROUP BY t.subject
      ORDER BY t.subject
    `);

    // 3. Topic-wise performance
    const topicResult = await pool.query(`
      SELECT
        t.subject,
        q.topic,

        COUNT(sa.id)::INTEGER AS questions_attempted,

        COUNT(*) FILTER (
          WHERE sa.is_correct = TRUE
        )::INTEGER AS correct_answers,

        COUNT(*) FILTER (
          WHERE sa.is_correct = FALSE
        )::INTEGER AS incorrect_answers,

        COALESCE(
          ROUND(
            (
              COUNT(*) FILTER (
                WHERE sa.is_correct = TRUE
              )::NUMERIC /
              NULLIF(
                COUNT(*) FILTER (
                  WHERE sa.is_correct IS NOT NULL
                ),
                0
              )
            ) * 100, 2
          ), 0
        ) AS accuracy

      FROM student_answers sa
      INNER JOIN questions q ON q.id = sa.question_id
      INNER JOIN test_attempts ta ON ta.id = sa.attempt_id
      INNER JOIN tests t ON t.id = ta.test_id

      WHERE ta.completed_at IS NOT NULL
        AND q.topic IS NOT NULL
        AND TRIM(q.topic) <> ''

      GROUP BY t.subject, q.topic
      ORDER BY accuracy ASC, questions_attempted DESC
    `);

    // 4. Recent test history
    const historyResult = await pool.query(`
      SELECT
        ta.id AS attempt_id,
        t.id AS test_id,
        t.title,
        t.subject,
        t.total_questions,
        ta.score,
        ta.correct_count,
        ta.incorrect_count,
        ta.unanswered_count,
        ta.started_at,
        ta.completed_at,

        CASE
          WHEN t.total_questions > 0
          THEN ROUND(
            (ta.score / (t.total_questions * 4.0)) * 100,
            2
          )
          ELSE 0
        END AS percentage

      FROM test_attempts ta
      INNER JOIN tests t ON t.id = ta.test_id

      WHERE ta.completed_at IS NOT NULL

      ORDER BY ta.completed_at DESC
      LIMIT 20
    `);

    // 5. Weak topics
    const weakTopics = topicResult.rows
      .filter(
        (topic) => Number(topic.questions_attempted) >= 3
      )
      .slice(0, 10);

    return res.status(200).json({
      success: true,

      overall: overallResult.rows[0],

      subject_performance: subjectResult.rows,

      topic_performance: topicResult.rows,

      weak_topics: weakTopics,

      recent_tests: historyResult.rows,
    });

  } catch (error) {
    console.error("Performance dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve performance data.",
      error: error.message,
    });
  }
};

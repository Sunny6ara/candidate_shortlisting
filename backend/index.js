require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const axios = require("axios");

const app = express();

app.use(cors());
app.use(express.json());

/* ======================================
   MongoDB Connection
====================================== */

mongoose.connect(process.env.MONGO_URI)
.then(() => {
  console.log("MongoDB Connected");
})
.catch((err) => {
  console.log(err);
});

/* ======================================
   Candidate Schema
====================================== */

const candidateSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },

  email: {
    type: String,
    required: true
  },

  skills: [
    {
      type: String
    }
  ],

  experience: {
    type: Number,
    required: true
  },

  bio: {
    type: String
  },

  saved: {
    type: Boolean,
    default: false
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Candidate = mongoose.model(
  "Candidate",
  candidateSchema
);

/* ======================================
   ROOT ROUTE
====================================== */

app.get("/", (req, res) => {

  res.send(
    "Candidate Shortlisting API Running"
  );

});

/* ======================================
   ADD CANDIDATE
====================================== */

app.post("/api/candidates", async (req, res) => {

  try {

    const {
      name,
      email,
      skills,
      experience,
      bio
    } = req.body;

    const candidate =
      await Candidate.create({
        name,
        email,
        skills,
        experience,
        bio
      });

    res.status(201).json({
      success: true,
      message: "Candidate Added",
      candidate
    });

  } catch (error) {

    res.status(500).json({
      success: false,
      error: error.message
    });

  }

});

/* ======================================
   GET ALL CANDIDATES
====================================== */

app.get("/api/candidates", async (req, res) => {

  try {

    const candidates =
      await Candidate.find()
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      total: candidates.length,
      candidates
    });

  } catch (error) {

    res.status(500).json({
      success: false,
      error: error.message
    });

  }

});

/* ======================================
   GET SINGLE CANDIDATE
====================================== */

app.get(
  "/api/candidates/:id",
  async (req, res) => {

    try {

      const candidate =
        await Candidate.findById(
          req.params.id
        );

      if (!candidate) {

        return res.status(404).json({
          success: false,
          message: "Candidate Not Found"
        });

      }

      res.json({
        success: true,
        candidate
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error: error.message
      });

    }

  }
);

/* ======================================
   UPDATE CANDIDATE
====================================== */

app.put(
  "/api/candidates/:id",
  async (req, res) => {

    try {

      const candidate =
        await Candidate.findByIdAndUpdate(
          req.params.id,
          req.body,
          { new: true }
        );

      res.json({
        success: true,
        message: "Candidate Updated",
        candidate
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error: error.message
      });

    }

  }
);

/* ======================================
   DELETE CANDIDATE
====================================== */

app.delete(
  "/api/candidates/:id",
  async (req, res) => {

    try {

      await Candidate.findByIdAndDelete(
        req.params.id
      );

      res.json({
        success: true,
        message: "Candidate Deleted"
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error: error.message
      });

    }

  }
);

/* ======================================
   SAVE SHORTLISTED CANDIDATE
====================================== */

app.put(
  "/api/candidates/save/:id",
  async (req, res) => {

    try {

      const candidate =
        await Candidate.findByIdAndUpdate(
          req.params.id,
          { saved: true },
          { new: true }
        );

      res.json({
        success: true,
        message: "Candidate Saved",
        candidate
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error: error.message
      });

    }

  }
);

/* ======================================
   SEARCH CANDIDATES
====================================== */

app.get(
  "/api/search",
  async (req, res) => {

    try {

      const keyword =
        req.query.skill;

      const candidates =
        await Candidate.find({
          skills: {
            $regex: keyword,
            $options: "i"
          }
        });

      res.json({
        success: true,
        candidates
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error: error.message
      });

    }

  }
);

/* ======================================
   BASIC MATCHING LOGIC
====================================== */

app.post("/api/match", async (req, res) => {

  try {

    const {
      requiredSkills,
      minExperience,
      preferredSkills
    } = req.body;

    const candidates =
      await Candidate.find();

    const rankedCandidates =
      candidates.map((candidate) => {

        const matchedSkills =
          candidate.skills.filter(
            (skill) =>
              requiredSkills.includes(skill)
          );

        const preferredMatched =
          preferredSkills
          ? candidate.skills.filter(
              (skill) =>
                preferredSkills.includes(skill)
            )
          : [];

        const skillScore =
          matchedSkills.length /
          requiredSkills.length;

        const preferredScore =
          preferredMatched.length * 0.1;

        const experienceScore =
          candidate.experience >=
          minExperience
            ? 1
            : 0;

        const totalScore =
          (
            skillScore * 0.7 +
            experienceScore * 0.2 +
            preferredScore
          ) * 100;

        let rank = "Low Match";

        if (totalScore >= 75) {
          rank = "High Match";
        }
        else if (totalScore >= 45) {
          rank = "Medium Match";
        }

        return {

          _id: candidate._id,

          name: candidate.name,

          email: candidate.email,

          skills: candidate.skills,

          experience:
            candidate.experience,

          bio: candidate.bio,

          matchedSkills,

          preferredMatched,

          matchScore:
            totalScore.toFixed(2),

          rank

        };

      });

    rankedCandidates.sort(
      (a, b) =>
        b.matchScore - a.matchScore
    );

    res.json({
      success: true,
      total: rankedCandidates.length,
      candidates: rankedCandidates
    });

  } catch (error) {

    res.status(500).json({
      success: false,
      error: error.message
    });

  }

});

/* ======================================
   AI SHORTLISTING
====================================== */

app.post(
  "/api/ai/shortlist",
  async (req, res) => {

    try {

      const {
        requiredSkills,
        minExperience
      } = req.body;

      const candidates =
        await Candidate.find();

      const prompt = `
You are an AI recruiter.

Job Requirements:
- Skills:
${requiredSkills.join(", ")}

- Minimum Experience:
${minExperience} years

Candidates:
${candidates.map((c, index) => `
${index + 1}.
Name: ${c.name}

Skills:
${c.skills.join(", ")}

Experience:
${c.experience} years

Bio:
${c.bio}
`).join("\n")}

Tasks:
1. Rank candidates from best to worst
2. Explain why each candidate is suitable
3. Mention strengths and weaknesses
4. Suggest top 3 candidates
`;

      const response =
        await axios.post(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            model: "openai/gpt-5.2",

            messages: [
              {
                role: "user",
                content: prompt
              }
            ]
          },
          {
            headers: {
              Authorization:
                `Bearer ${process.env.OPENROUTER_API_KEY}`,

              "Content-Type":
                "application/json"
            }
          }
        );

      res.json({
        success: true,

        aiRecommendation:
          response.data.choices[0]
          .message.content
      });

    } catch (error) {

      console.log(
        error.response?.data ||
        error.message
      );

      res.status(500).json({
        success: false,
        error:
          "AI Shortlisting Failed"
      });

    }

  }
);

/* ======================================
   AI INTERVIEW QUESTIONS
====================================== */

app.post(
  "/api/interview-questions",
  async (req, res) => {

    try {

      const { skills } = req.body;

      const prompt = `
Generate 10 technical interview questions
with answers for these skills:

${skills.join(", ")}

Difficulty:
Medium to Advanced
`;

      const response =
        await axios.post(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            model: "openai/gpt-5.2",

            messages: [
              {
                role: "user",
                content: prompt
              }
            ]
          },
          {
            headers: {
              Authorization:
                `Bearer ${process.env.OPENROUTER_API_KEY}`,

              "Content-Type":
                "application/json"
            }
          }
        );

      res.json({
        success: true,

        questions:
          response.data.choices[0]
          .message.content
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error:
          "Interview Question Generation Failed"
      });

    }

  }
);

/* ======================================
   GET SAVED CANDIDATES
====================================== */

app.get(
  "/api/saved",
  async (req, res) => {

    try {

      const candidates =
        await Candidate.find({
          saved: true
        });

      res.json({
        success: true,
        candidates
      });

    } catch (error) {

      res.status(500).json({
        success: false,
        error: error.message
      });

    }

  }
);

/* ======================================
   START SERVER
====================================== */

const PORT =
  process.env.PORT || 5000;

app.listen(PORT, () => {

  console.log(
    `Server Running On Port ${PORT}`
  );

});
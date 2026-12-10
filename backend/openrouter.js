import fs from "fs";
import { OpenRouter } from "@openrouter/sdk";

const openrouter = new OpenRouter({
  apiKey: "<OPENROUTER_API_KEY>"
});

const imageBase64 = (await fs.promises.readFile("image.png")).toString("base64");

// The model answers narrow, typed questions about the state. Your code owns the workflow.
const decision = await openrouter.alpha.decisions.create({
  decisionsRequest: {
    model: "perplexity/pplx-decider-v1.3:free",
    state: [
      "Listing: vintage red bicycle, light scratches on the frame",
      { type: "image_url", image_url: { url: `data:image/png;base64,${imageBase64}` } }
    ],
    questions: {
      matches_listing: {
        type: "noul",
        instructions: "Does the attached media show the listed item?",
        criteria: {
          true: "The listed item is shown",
          false: "Something else or nothing is shown"
        }
      },
      category: {
        type: "choice",
        instructions: "Which category fits this listing?",
        criteria: {
          bikes: "Complete bicycles",
          parts: "Components and accessories",
          apparel: "Clothing and gear"
        }
      },
      condition: {
        type: "score",
        instructions: "How worn is the item?",
        criteria: ["Like new", "Light wear", "Heavy wear"]
      }
    }
  }
});

const { matches_listing, category, condition } = decision.answers;
if (matches_listing.type === "noul" && category.type === "choice" && condition.type === "score") {
  // noul is a probability from 0 (no) to 1 (yes); choice and score carry the full distribution.
  console.log(matches_listing.noul, category.choice, category.probabilities, condition.score);
  if (matches_listing.noul > 0.8 && category.choice === "bikes") {
    // publishListing(...)
  }
}
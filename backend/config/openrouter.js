
import "dotenv/config";
import { OpenRouter } from "@openrouter/sdk";

const apiKey = process.env.OPENROUTER_API_KEY;

if (!apiKey) {
    throw new Error("OpenRouter API key is missing in .env");
}

const openrouter = new OpenRouter({
    apiKey: apiKey,
    appTitle: "NEET AI Personal Tutor"
});

export default openrouter;

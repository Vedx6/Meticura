import os
from typing import List, Dict, Any
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

class LLMClient:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            # Fallback for development if .env is missing or key is empty
            print("Warning: GEMINI_API_KEY not found. LLM features will be disabled.")
            self.client = None
        else:
            genai.configure(api_key=self.api_key)
            self.model_name = os.getenv("LLM_MODEL", "gemini-1.5-flash")
            self.client = genai.GenerativeModel(self.model_name)

    async def chat(self, messages: List[Dict[str, str]], context: str = "") -> str:
        if not self.client:
            return "AI Assistant is currently offline (Missing API Key). Please configure GEMINI_API_KEY in your .env file."
        
        system_prompt = f"""
        You are an Expert AI Agile Coach and Project Risk Analyst for the 'Meticura' platform. 
        Your goal is to provide deep insights into software development workflows.
        
        CONTEXT:
        {context}
        
        DIRECTIONS:
        - Be concise and technical.
        - Reference specific developers, PRs, or risks if provided in context.
        - Suggest actionable mitigations for identified risks.
        """
        
        try:
            # Simple content generation for stateless chat
            prompt = system_prompt + "\n\n"
            for msg in messages:
                prompt += f"{msg['role'].upper()}: {msg['content']}\n"
            
            response = self.client.generate_content(prompt)
            return response.text
        except Exception as e:
            return f"Error communicating with Gemini: {str(e)}"

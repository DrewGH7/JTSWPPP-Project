# JT-SWPPP: AI Engine Setup & API Key Guide

To power the automated SWPPP compliance reports and analyze site photos, the JT-SWPPP web app requires access to commercial AI engines. 
Because AI processing costs money per analysis, you will need to generate your own private API Keys linked to your own company billing accounts. 
This guide explains how to generate the required keys and securely hand them off to the development environment.
---

## 1. OpenAI (Required)
The primary engine running the JT-SWPPP image analysis is **GPT-4o**. This is OpenAI's fastest and most cost-effective model for high-resolution vision tasks.

### How to get your OpenAI API Key:
1. **Create an Account:** Go to (https://platform.openai.com/) and sign up or log in. *(Note: This is different from a standard ChatGPT Plus subscription; it is a separate developer portal).*
2. **Set Up Billing:** On the main dashboard, click the **Settings (Gear Icon)** in the top right corner and navigate to **Billing** on the left side navigation bar.
   * Add a payment method and purchase a small initial block of credits (e.g., $10) for the API to activate. If there are no credits, the program will not work. 
   * **Pro-Tip:** To avoid manually purchasing credits in the future, you have the option to toggle on **Auto-recharge** on the billing page. You can set it to automatically add $10 only when your balance drops below $5.
3. **Generate the Key:** * Click **API keys** on the left-hand menu.
   * Click **Create new secret key**.
   * Name it something recognizable, like "JT-SWPPP Production".
   * **IMPORTANT:** Copy this key immediately. It will look like a long string of random letters and numbers starting with `sk-proj-`. OpenAI will not show you this full key again once you close the window.

---

## 2. Google Gemini (Optional / Backup)
The application is built with a smart fallback system. If OpenAI's servers ever go down, the app can automatically route the site photos to Google's **Gemini 2.5 Pro** engine. While optional, providing this key makes the app more reliable in case open ai is not working.

### How to get your Google Gemini API Key:
1. **Log In:** Go to (https://aistudio.google.com/) and sign in with a company Google account.
2. **Generate the Key:** * Click **Get API key** in the left-hand navigation menu.
   * Click the blue **Create API key** button.
   * Select **Create API key in a new project**.
   * **IMPORTANT:** Copy the generated key. It will be a long string of letters and numbers. 

---

## 3. Handoff Instructions
**SECURITY:** Remember that the API key should be kept secure and private. Someone with this key could purchase credits from your credit card without your consent. 

Once you have generated your keys you can send them to Connor and he can pass them along to me. I will place them in the .env file that is in the main JT-SWPPP folder, as well as update the AI variables on railway.

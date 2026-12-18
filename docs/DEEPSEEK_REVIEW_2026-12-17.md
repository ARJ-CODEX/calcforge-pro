# DeepSeek review attempt — CalcForge Pro+Lite (2026-12-17)

Model: TokenRouter `deepseek/deepseek-v4.1-flash-1214-free` (free only).
Sent: current `core.js` + `app.js` for both Pro and Lite, with final display spec and warning that Qwen falsely claimed fixes absent.

## Result: no review produced
Every attempt consumed the entire output budget on reasoning and returned zero content (`finish: length`, content_chars 0):
1. reasoning_effort max, both apps (~104k chars), max_tokens 32768 — 293.5s, all 32768 reasoning tokens.
2. reasoning_effort max, Pro only (~53k chars), max_tokens 32768 — 311.6s, all reasoning.
3. reasoning_effort max, both apps, max_tokens 131072 — 1069.4s, all 131072 reasoning tokens, zero content.
4. reasoning_effort high, both apps, 32768 — 378.5s, zero content.
5. reasoning_effort low, both apps, 32768 — 381.2s, zero content.
6. no reasoning field, Pro only, 32768 — 291.3s, zero content.

Conclusion: this free DeepSeek model does not finish thinking on a large code-review prompt regardless of reasoning_effort; no score or bug list was obtained. Do not treat this as a review. Qwen's claim that fixes were absent was already verified false against source by the parent agent.

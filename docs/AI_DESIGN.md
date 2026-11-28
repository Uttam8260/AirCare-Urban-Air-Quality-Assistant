# AirCare assistant design

## Gemini integration

The browser posts a bounded question and only relevant selected context to `/api/chat`. The Vercel function validates method, body size, question and structure; applies a best-effort per-instance rate limit; and invokes the Google GenAI SDK with `GEMINI_API_KEY`, which is never sent to the browser. The prompt requires the model to use supplied readings only, disclose model provenance, avoid diagnosis, and say when data is missing.

The server does not log prompt text, preferences, or keys. Responses are length-bounded by the generation configuration. Errors return a generic service error without exposing provider details. A timeout is configured for the generation call.

## Fallback behavior

If the function is unavailable, unconfigured, or returns an error, the browser provides rule-based answers about activity, pollutants, indoor air, forecast timing, and AQI. The fallback uses the current selected location/data and explicitly says when data is insufficient. Indoor guidance recommends mechanical HEPA filtration and source reduction; it warns against ozone generators and does not claim plants purify rooms.

## Privacy boundary

The assistant request contains the question, selected city name, current snapshot, up to 24 forecast points, activity type, and voluntarily selected sensitivity options. It does not include precise coordinates, user identity, stored pollution reports, or unrelated browser data. The app does not retain chat history on a server.

## Limitations

Gemini output can still be imperfect despite grounding constraints. The interface labels fallback vs Gemini responses and advises that information is not medical advice. The API's in-memory rate limiter may reset across serverless instances and should be replaced with a shared limiter for larger-scale deployment.

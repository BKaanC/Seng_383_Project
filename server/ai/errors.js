// Thrown when the AI service cannot give a summary: it is not configured,
// cannot be reached, is too slow or returns an unusable answer (FR-M8-07).
// The route turns it into a 503 so the rest of the application keeps working.
class AiUnavailableError extends Error {}

module.exports = { AiUnavailableError };

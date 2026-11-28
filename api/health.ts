type ApiResponse = { status(code: number): ApiResponse; json(body: unknown): ApiResponse };

export default function handler(_request: { method?: string }, response: ApiResponse) {
  response.status(200).json({ status: 'ok', service: 'aircare-api' });
}

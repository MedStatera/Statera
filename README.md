# Tideway Staffing Shift Assistant

## Requirements

- Node.js 24.12 or newer
- npm
- The included `.env` file already contains the Groq API key for the review period

## Run locally

1. Open Terminal.
2. Go to this project folder:

   ```sh
   cd ~/Desktop/final
   ```

3. Install the dependencies:

   ```sh
   npm install
   ```

4. The project already includes `.env` with the Groq API key. If you prefer to use your own key, replace the value of `GROQ_API_KEY` in that file.

5. Start the app:

   ```sh
   npm start
   ```

6. Open http://127.0.0.1:3000 in your browser.

Keep Terminal open while using the app. Press `Control+C` to stop the server.

## Main demo

As Manager, ask who is checked in and how many spots are open. To invite someone, ask to invite a worker, choose the correct person if the name is ambiguous, and confirm the invitation.

## Checks

```sh
npm run typecheck
npm run format:check
npm test
```

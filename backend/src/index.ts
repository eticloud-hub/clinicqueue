import 'dotenv/config';

import { app } from './app.js';

const PORT = process.env.PORT ?? 3000;

app.listen(PORT, () => {
  console.log(`🚀 ClinicQueue backend listening on http://localhost:${PORT}`);
  console.log(`📅 Date: ${new Date().toISOString()}`);
});
import 'dotenv/config';
import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp(config);

app.listen(config.port, () => {
  console.log(`Backend RTC ouvindo em http://localhost:${config.port}`);
});


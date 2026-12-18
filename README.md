# JLZ-UNO

এটি বন্ধুদের সঙ্গে অনলাইনে খেলার জন্য একটি UNO-ধরনের কার্ড গেম। একজন ঘর তৈরি করবে, অন্যরা ৬ সংখ্যার কোড দিয়ে যোগ দেবে। এক ঘরে ২–৪ জন খেলতে পারবে।

## নিজের কম্পিউটারে চালানো

1. [Node.js 18 বা নতুন সংস্করণ](https://nodejs.org/) ইনস্টল করো।
2. এই project folder-এ Terminal বা Command Prompt খুলে চালাও:

   ```bash
   npm install
   npm start
   ```

3. Browser-এ `http://localhost:3000` খোলো।

## বন্ধুদের জন্য অনলাইন লিংক বানানো

গেমটি চালাতে Node.js server লাগে, তাই শুধু GitHub Pages-এ রাখলে চলবে না। উদাহরণ হিসেবে Render ব্যবহার করা যায়:

1. Render-এ account খুলে **New → Web Service** বেছে নাও।
2. GitHub account connect করে `JLZ-707/JLZ-UNO` repository বেছে নাও।
3. Build Command হিসেবে `npm install` এবং Start Command হিসেবে `npm start` দাও।
4. **Create Web Service** চাপো। Deploy শেষ হলে Render যে website link দেবে, সেটি বন্ধুদের পাঠাও।

## ফাইলগুলো

- `server.js`: গেমের server ও নিয়ম চালায়।
- `public/index.html`: গেমের পেজ।
- `public/style.css`: গেমের চেহারা।
- `public/client.js`: browser-এর game controls।
- `package.json`: গেম চালানোর প্রয়োজনীয় Node.js তথ্য।

`JLZ-UNO-project.zip` শুধু মূল আপলোডের কপি; গেম চালানোর জন্য উপরের আলাদা ফাইলগুলো ব্যবহার হবে।

## মনে রাখবে

- ঘর ও চলমান game server-এর memory-তে থাকে; server restart হলে game মুছে যাবে।
- এটি UNO-ধরনের fan game, অফিসিয়াল UNO পণ্য নয়।

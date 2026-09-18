// @ts-ignore
import fetch from 'node-fetch';

async function run() {
  for (const email of ['driver@campus.edu', 'driver@camous.edu', 'student@campus.edu', 'admin@campus.edu']) {
    const res = await fetch('http://localhost:5000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password123!' })
    });
    console.log(`[${email}] -> STATUS: ${res.status}`);
    const data = await res.json();
    console.log(`[${email}] -> SUCCESS: ${data.success}, ROLE: ${data.data?.user?.role}`);
  }
}
run();

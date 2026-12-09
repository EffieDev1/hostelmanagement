import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import pool from '../config/db.js';
import { bookRoom } from '../services/allocationService.js';

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root'
};

let testUserIds = [];
let testStudentIds = [];
let testRoomId = null;
let testHostelId = null;

async function setupSchema() {
  const connection = await mysql.createConnection({ ...dbConfig, multipleStatements: true });
  try {
    const schema = await readFile(new URL('../../../database/schema.sql', import.meta.url), 'utf8');
    await connection.query(schema);
  } finally {
    await connection.end();
  }
}

async function createTestData() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[studentRole]] = await connection.query("SELECT id FROM roles WHERE name = 'student'");
    if (!studentRole) throw new Error('Student role is missing from the test database');

    const stamp = Date.now();
    const [hostelResult] = await connection.query(
      "INSERT INTO hostels (name, code, gender_policy, is_active) VALUES (?, ?, 'mixed', 1)",
      ['CI concurrency test hostel', 'CI' + String(stamp).slice(-12)]
    );
    testHostelId = hostelResult.insertId;

    const [roomResult] = await connection.query(
      "INSERT INTO rooms (hostel_id, room_number, capacity, price, status) VALUES (?, 'RACE-1', 1, 2750.50, 'available')",
      [testHostelId]
    );
    testRoomId = roomResult.insertId;

    for (let index = 0; index < 20; index += 1) {
      const [userResult] = await connection.query(
        'INSERT INTO users (role_id, full_name, email, password_hash) VALUES (?, ?, ?, ?)',
        [studentRole.id, 'Concurrency Student ' + index, 'ci-' + stamp + '-' + index + '@example.test', 'not-used-by-this-test']
      );
      testUserIds.push(userResult.insertId);
      const [studentResult] = await connection.query(
        "INSERT INTO students (user_id, admission_number, gender) VALUES (?, ?, 'unspecified')",
        [userResult.insertId, 'CI-' + stamp + '-' + index]
      );
      testStudentIds.push(studentResult.insertId);
      await connection.query(
        "INSERT INTO applications (student_id, status) VALUES (?, 'approved')",
        [studentResult.insertId]
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function cleanup() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (testStudentIds.length) {
      const placeholders = testStudentIds.map(() => '?').join(',');
      await connection.query('DELETE FROM allocations WHERE student_id IN (' + placeholders + ')', testStudentIds);
      await connection.query('DELETE FROM applications WHERE student_id IN (' + placeholders + ')', testStudentIds);
    }
    if (testUserIds.length) {
      const placeholders = testUserIds.map(() => '?').join(',');
      await connection.query('DELETE FROM idempotency_records WHERE user_id IN (' + placeholders + ')', testUserIds);
      await connection.query('DELETE FROM students WHERE user_id IN (' + placeholders + ')', testUserIds);
      await connection.query('DELETE FROM users WHERE id IN (' + placeholders + ')', testUserIds);
    }
    if (testRoomId) await connection.query('DELETE FROM rooms WHERE id = ?', [testRoomId]);
    if (testHostelId) await connection.query('DELETE FROM hostels WHERE id = ?', [testHostelId]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function main() {
  await setupSchema();
  await createTestData();

  const attempts = await Promise.all(testStudentIds.map((studentId, index) => bookRoom({
    userId: testUserIds[index],
    studentId,
    roomId: testRoomId,
    idempotencyKey: 'race-test-key-' + index + '-' + testRunStamp
  })));

  const successful = attempts.filter(result => result.status === 201);
  const rejected = attempts.filter(result => result.status === 409);
  assert.equal(successful.length, 1, 'Exactly one booking should get the final bed');
  assert.equal(rejected.length, 19, 'The other 19 booking attempts should be rejected');

  const [[occupancy]] = await pool.query(
    "SELECT COUNT(*) AS occupied FROM allocations WHERE room_id = ? AND status = 'active'",
    [testRoomId]
  );
  assert.equal(Number(occupancy.occupied), 1, 'Room occupancy must never exceed its capacity');

  const winnerIndex = attempts.findIndex(result => result.status === 201);
  const replay = await bookRoom({
    userId: testUserIds[winnerIndex],
    studentId: testStudentIds[winnerIndex],
    roomId: testRoomId,
    idempotencyKey: 'race-test-key-' + winnerIndex + '-' + testRunStamp
  });
  assert.equal(successful[0].body.room_price, 2750.5, 'Booking should store the room configured bed price');
  assert.equal(replay.status, 201, 'Retry should return the original successful response');
  assert.equal(replay.replayed, true, 'Retry should be marked as a replay');
  assert.deepEqual(replay.body, successful[0].body, 'Retry should return the same booking result');

  const mismatch = await bookRoom({
    userId: testUserIds[winnerIndex],
    studentId: testStudentIds[winnerIndex],
    roomId: testRoomId + 1,
    idempotencyKey: 'race-test-key-' + winnerIndex + '-' + testRunStamp
  });
  assert.equal(mismatch.status, 409, 'Reusing a key with a different request must be rejected');

  console.log('PASS: 20 concurrent booking attempts created exactly one active allocation.');
  console.log('PASS: retrying the same idempotency key replayed the original result.');
  console.log('PASS: reusing an idempotency key with a different room was rejected.');
}

const testRunStamp = Date.now();

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (cleanupError) {
    console.error('Test cleanup failed:', cleanupError);
    process.exitCode = 1;
  }
  await pool.end();
}

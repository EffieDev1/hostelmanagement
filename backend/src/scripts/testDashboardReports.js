import assert from 'node:assert/strict';
import pool from '../config/db.js';
import { getActivityReport, getDashboardSummary, getOccupancyReport } from '../services/dashboardService.js';

let userId = null;
let studentId = null;
let hostelId = null;
let roomId = null;
let applicationId = null;
let allocationId = null;
let paymentIds = [];

async function setup() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[role]] = await connection.query("SELECT id FROM roles WHERE name = 'student'");
    const stamp = Date.now();
    const [user] = await connection.query(
      'INSERT INTO users (role_id, full_name, email, password_hash) VALUES (?, ?, ?, ?)',
      [role.id, 'Dashboard Report Test', 'dashboard-report-' + stamp + '@example.test', 'not-used-by-this-test']
    );
    userId = user.insertId;

    const [student] = await connection.query(
      "INSERT INTO students (user_id, admission_number, gender) VALUES (?, ?, 'unspecified')",
      [userId, 'DASH-' + stamp]
    );
    studentId = student.insertId;

    const [hostel] = await connection.query(
      "INSERT INTO hostels (name, code, gender_policy, is_active) VALUES ('Dashboard Report Test Hostel', ?, 'mixed', 1)",
      ['DASH' + String(stamp).slice(-10)]
    );
    hostelId = hostel.insertId;

    const [room] = await connection.query(
      "INSERT INTO rooms (hostel_id, room_number, capacity, price, status) VALUES (?, 'REPORT-1', 3, 2400.00, 'available')",
      [hostelId]
    );
    roomId = room.insertId;

    const [application] = await connection.query(
      "INSERT INTO applications (student_id, status) VALUES (?, 'approved')",
      [studentId]
    );
    applicationId = application.insertId;

    const [allocation] = await connection.query(
      "INSERT INTO allocations (student_id, room_id, allocated_by, room_price, status) VALUES (?, ?, ?, 2400.00, 'active')",
      [studentId, roomId, userId]
    );
    allocationId = allocation.insertId;

    const [verified] = await connection.query(
      "INSERT INTO payments (student_id, allocation_id, amount, payment_method, reference_number, status) VALUES (?, ?, 1234.50, 'bank', ?, 'verified')",
      [studentId, allocationId, 'DASH-VERIFIED-' + stamp]
    );
    const [pending] = await connection.query(
      "INSERT INTO payments (student_id, allocation_id, amount, payment_method, reference_number, status) VALUES (?, ?, 500.00, 'mobile_money', ?, 'pending')",
      [studentId, allocationId, 'DASH-PENDING-' + stamp]
    );
    paymentIds = [verified.insertId, pending.insertId];
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function cleanup() {
  if (!userId) return;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (paymentIds.length) await connection.query('DELETE FROM payments WHERE id IN (?)', [paymentIds]);
    if (allocationId) await connection.query('DELETE FROM allocations WHERE id = ?', [allocationId]);
    if (applicationId) await connection.query('DELETE FROM applications WHERE id = ?', [applicationId]);
    if (studentId) await connection.query('DELETE FROM students WHERE id = ?', [studentId]);
    await connection.query('DELETE FROM users WHERE id = ?', [userId]);
    if (roomId) await connection.query('DELETE FROM rooms WHERE id = ?', [roomId]);
    if (hostelId) await connection.query('DELETE FROM hostels WHERE id = ?', [hostelId]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function main() {
  await setup();
  const studentSummary = await getDashboardSummary({ role: 'student', userId, studentId });
  assert.equal(studentSummary.role, 'student');
  assert.equal(studentSummary.applications.total, 1);
  assert.equal(studentSummary.allocations.active, 1);
  assert.equal(studentSummary.payments.total, 2);
  assert.equal(studentSummary.payments.verifiedAmount, 1234.5);
  assert.equal(studentSummary.payments.pendingAmount, 500);
  assert.equal(studentSummary.activeAllocation.room_number, 'REPORT-1');
  assert.equal(Number(studentSummary.activeAllocation.room_price), 2400);
  assert.equal('recentPayments' in studentSummary, false, 'Student summary must not include institution-wide recent payments');

  const adminSummary = await getDashboardSummary({ role: 'admin', userId, studentId: null });
  assert.equal(adminSummary.students, 1);
  assert.equal(adminSummary.hostels, 1);
  assert.equal(adminSummary.rooms, 1);
  assert.equal(adminSummary.totalBeds, 3);
  assert.equal(adminSummary.occupiedBeds, 1);
  assert.equal(adminSummary.availableBeds, 2);
  assert.equal(adminSummary.occupancyByHostel[0].totalBeds, 3);
  assert.equal(adminSummary.occupancyByHostel[0].occupiedBeds, 1);
  assert.equal(adminSummary.occupancyByHostel[0].averageBedPrice, 2400);
  assert.equal(adminSummary.occupancyByHostel[0].fullCapacityValue, 7200);
  assert.equal(adminSummary.occupancyByHostel[0].allocatedBedValue, 2400);

  const occupancy = await getOccupancyReport();
  const hostelOccupancy = occupancy.find(row => Number(row.id) === Number(hostelId));
  assert.ok(hostelOccupancy, 'Test hostel should appear in the occupancy report');
  assert.equal(hostelOccupancy.total_beds, 3);
  assert.equal(hostelOccupancy.occupied_beds, 1);
  assert.equal(hostelOccupancy.available_beds, 2);
  assert.equal(hostelOccupancy.occupancy_rate, 33.33);
  assert.equal(hostelOccupancy.average_bed_price, 2400);
  assert.equal(hostelOccupancy.full_capacity_value, 7200);
  assert.equal(hostelOccupancy.allocated_bed_value, 2400);

  const [[todayRow]] = await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today");
  const report = await getActivityReport({ from: todayRow.today, to: todayRow.today });
  assert.equal(report.payments.total, 2);
  assert.equal(report.payments.verified, 1);
  assert.equal(report.payments.pending, 1);
  assert.equal(report.payments.verifiedAmount, 1234.5);
  assert.equal(report.applications.total, 1);
  assert.equal(report.applications.approved, 1);
  assert.equal(report.paymentMethods.length, 2);

  console.log('PASS: student dashboard totals are scoped to that student.');
  console.log('PASS: administrator dashboard computes overall totals and hostel occupancy.');
  console.log('PASS: occupancy report counts room capacity once.');
  console.log('PASS: date-filtered payment and application reports return expected aggregates.');
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error('Dashboard report test cleanup failed:', error);
    process.exitCode = 1;
  }
  await pool.end();
}

import pool from '../config/db.js';

function asNumber(value) {
  return Number(value || 0);
}

export async function getDashboardSummary({ role, userId, studentId }) {
  if (role === 'student') {
    if (!studentId) {
      return {
        role: 'student',
        applications: { total: 0, pending: 0, approved: 0, rejected: 0 },
        allocations: { total: 0, active: 0 },
        payments: { total: 0, pending: 0, verified: 0, rejected: 0, verifiedAmount: 0, pendingAmount: 0 },
        activeAllocation: null
      };
    }

    const [[applicationRows], [allocationRows], [paymentRows], [activeRows]] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(status = 'pending'), 0) AS pending,
                COALESCE(SUM(status = 'approved'), 0) AS approved,
                COALESCE(SUM(status = 'rejected'), 0) AS rejected
           FROM applications WHERE student_id = ?`,
        [studentId]
      ),
      pool.query(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(status = 'active'), 0) AS active
           FROM allocations WHERE student_id = ?`,
        [studentId]
      ),
      pool.query(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(status = 'pending'), 0) AS pending,
                COALESCE(SUM(status = 'verified'), 0) AS verified,
                COALESCE(SUM(status = 'rejected'), 0) AS rejected,
                COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verifiedAmount,
                COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pendingAmount
           FROM payments WHERE student_id = ?`,
        [studentId]
      ),
      pool.query(
        `SELECT a.id, a.allocated_at, a.status, rm.room_number, COALESCE(a.room_price, rm.price) AS room_price, h.name AS hostel_name
           FROM allocations a
           JOIN rooms rm ON rm.id = a.room_id
           JOIN hostels h ON h.id = rm.hostel_id
          WHERE a.student_id = ? AND a.status = 'active'
          ORDER BY a.allocated_at DESC LIMIT 1`,
        [studentId]
      )
    ]);

    const apps = applicationRows[0];
    const allocations = allocationRows[0];
    const payments = paymentRows[0];
    return {
      role: 'student',
      applications: {
        total: asNumber(apps.total), pending: asNumber(apps.pending),
        approved: asNumber(apps.approved), rejected: asNumber(apps.rejected)
      },
      allocations: { total: asNumber(allocations.total), active: asNumber(allocations.active) },
      payments: {
        total: asNumber(payments.total), pending: asNumber(payments.pending),
        verified: asNumber(payments.verified), rejected: asNumber(payments.rejected),
        verifiedAmount: asNumber(payments.verifiedAmount), pendingAmount: asNumber(payments.pendingAmount)
      },
      activeAllocation: activeRows[0] || null
    };
  }

  const [[studentRows], [hostelRows], [roomRows], [allocationRows], [applicationRows], [paymentRows], [recentPayments], [paymentTrend], [occupancyRows]] = await Promise.all([
    pool.query('SELECT COUNT(*) AS total FROM students'),
    pool.query('SELECT COUNT(*) AS total FROM hostels WHERE is_active = 1'),
    pool.query(
      `SELECT COUNT(r.id) AS totalRooms,
              COALESCE(SUM(r.capacity), 0) AS totalBeds
         FROM rooms r JOIN hostels h ON h.id = r.hostel_id
        WHERE h.is_active = 1`
    ),
    pool.query(
      `SELECT COUNT(a.id) AS activeAllocations,
              COALESCE(SUM(r.capacity), 0) AS allocatedRoomCapacity
         FROM allocations a
         JOIN rooms r ON r.id = a.room_id
         JOIN hostels h ON h.id = r.hostel_id
        WHERE a.status = 'active' AND h.is_active = 1`
    ),
    pool.query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(status = 'pending'), 0) AS pending,
              COALESCE(SUM(status = 'approved'), 0) AS approved,
              COALESCE(SUM(status = 'rejected'), 0) AS rejected
         FROM applications`
    ),
    pool.query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(status = 'pending'), 0) AS pending,
              COALESCE(SUM(status = 'verified'), 0) AS verified,
              COALESCE(SUM(status = 'rejected'), 0) AS rejected,
              COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verifiedAmount,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pendingAmount
         FROM payments`
    ),
    pool.query(
      `SELECT p.id, p.amount, p.status, p.source, p.created_at,
              u.full_name AS student_name, s.admission_number
         FROM payments p
         JOIN students s ON s.id = p.student_id
         JOIN users u ON u.id = s.user_id
        ORDER BY p.created_at DESC LIMIT 8`
    ),
    pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month,
              COUNT(*) AS payments,
              COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verifiedAmount,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pendingAmount
         FROM payments
        WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
        GROUP BY DATE_FORMAT(created_at, '%Y-%m')
        ORDER BY month ASC`
    ),
    pool.query(
      `SELECT h.id, h.name, h.code,
              (SELECT COUNT(*) FROM rooms r WHERE r.hostel_id = h.id) AS roomCount,
              (SELECT COALESCE(SUM(r.capacity), 0) FROM rooms r WHERE r.hostel_id = h.id) AS totalBeds,
              (SELECT COUNT(*) FROM allocations a JOIN rooms r ON r.id = a.room_id
                WHERE r.hostel_id = h.id AND a.status = 'active') AS occupiedBeds,
              (SELECT COALESCE(AVG(NULLIF(r.price, 0)), 0) FROM rooms r WHERE r.hostel_id = h.id) AS averageBedPrice,
              (SELECT COALESCE(SUM(r.capacity * r.price), 0) FROM rooms r WHERE r.hostel_id = h.id) AS fullCapacityValue,
              (SELECT COALESCE(SUM(COALESCE(a.room_price, r.price)), 0)
                 FROM allocations a JOIN rooms r ON r.id = a.room_id
                WHERE r.hostel_id = h.id AND a.status = 'active') AS allocatedBedValue
         FROM hostels h
        WHERE h.is_active = 1
        ORDER BY h.name ASC`
    )
  ]);

  const beds = asNumber(roomRows[0].totalBeds);
  const occupied = asNumber(allocationRows[0].activeAllocations);
  return {
    role: 'admin',
    students: asNumber(studentRows[0].total),
    hostels: asNumber(hostelRows[0].total),
    rooms: asNumber(roomRows[0].totalRooms),
    totalBeds: beds,
    occupiedBeds: occupied,
    availableBeds: Math.max(0, beds - occupied),
    occupancyRate: beds > 0 ? Math.round((occupied / beds) * 10000) / 100 : 0,
    activeAllocations: occupied,
    applications: {
      total: asNumber(applicationRows[0].total),
      pending: asNumber(applicationRows[0].pending),
      approved: asNumber(applicationRows[0].approved),
      rejected: asNumber(applicationRows[0].rejected)
    },
    payments: {
      total: asNumber(paymentRows[0].total),
      pending: asNumber(paymentRows[0].pending),
      verified: asNumber(paymentRows[0].verified),
      rejected: asNumber(paymentRows[0].rejected),
      verifiedAmount: asNumber(paymentRows[0].verifiedAmount),
      pendingAmount: asNumber(paymentRows[0].pendingAmount)
    },
    recentPayments,
    paymentTrend,
    occupancyByHostel: occupancyRows.map(row => {
      const totalBeds = asNumber(row.totalBeds);
      const occupiedBeds = asNumber(row.occupiedBeds);
      return {
        ...row,
        roomCount: asNumber(row.roomCount),
        totalBeds,
        occupiedBeds,
        availableBeds: Math.max(0, totalBeds - occupiedBeds),
        averageBedPrice: asNumber(row.averageBedPrice),
        fullCapacityValue: asNumber(row.fullCapacityValue),
        allocatedBedValue: asNumber(row.allocatedBedValue),
        occupancyRate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 10000) / 100 : 0
      };
    })
  };
}

export async function getOccupancyReport() {
  const [rows] = await pool.query(
    `SELECT h.id, h.name AS hostel_name, h.code,
            (SELECT COUNT(*) FROM rooms r WHERE r.hostel_id = h.id) AS room_count,
            (SELECT COALESCE(SUM(r.capacity), 0) FROM rooms r WHERE r.hostel_id = h.id) AS total_beds,
            (SELECT COUNT(*) FROM allocations a JOIN rooms r ON r.id = a.room_id
              WHERE r.hostel_id = h.id AND a.status = 'active') AS occupied_beds,
            (SELECT COALESCE(AVG(NULLIF(r.price, 0)), 0) FROM rooms r WHERE r.hostel_id = h.id) AS average_bed_price,
            (SELECT COALESCE(SUM(r.capacity * r.price), 0) FROM rooms r WHERE r.hostel_id = h.id) AS full_capacity_value,
            (SELECT COALESCE(SUM(COALESCE(a.room_price, r.price)), 0)
               FROM allocations a JOIN rooms r ON r.id = a.room_id
              WHERE r.hostel_id = h.id AND a.status = 'active') AS allocated_bed_value
       FROM hostels h
      WHERE h.is_active = 1
      ORDER BY h.name ASC`
  );
  return rows.map(row => {
    const totalBeds = asNumber(row.total_beds);
    const occupiedBeds = asNumber(row.occupied_beds);
    return {
      ...row,
      room_count: asNumber(row.room_count),
      total_beds: totalBeds,
      occupied_beds: occupiedBeds,
      available_beds: Math.max(0, totalBeds - occupiedBeds),
      average_bed_price: asNumber(row.average_bed_price),
      full_capacity_value: asNumber(row.full_capacity_value),
      allocated_bed_value: asNumber(row.allocated_bed_value),
      occupancy_rate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 10000) / 100 : 0
    };
  });
}

export async function getActivityReport({ from, to }) {
  const [paymentSummary] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(status = 'pending'), 0) AS pending,
            COALESCE(SUM(status = 'verified'), 0) AS verified,
            COALESCE(SUM(status = 'rejected'), 0) AS rejected,
            COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_amount,
            COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pending_amount
       FROM payments
      WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to]
  );
  const [applicationSummary] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(status = 'pending'), 0) AS pending,
            COALESCE(SUM(status = 'approved'), 0) AS approved,
            COALESCE(SUM(status = 'rejected'), 0) AS rejected,
            COALESCE(SUM(status = 'allocated'), 0) AS allocated
       FROM applications
      WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to]
  );
  const [paymentMethods] = await pool.query(
    `SELECT payment_method, source, status, COUNT(*) AS count,
            COALESCE(SUM(amount), 0) AS amount
       FROM payments
      WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY payment_method, source, status
      ORDER BY payment_method, source, status`,
    [from, to]
  );
  const [dailyPayments] = await pool.query(
    `SELECT DATE(created_at) AS day, COUNT(*) AS count,
            COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_amount,
            COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pending_amount
       FROM payments
      WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY DATE(created_at)
      ORDER BY day ASC`,
    [from, to]
  );

  const payment = paymentSummary[0];
  const application = applicationSummary[0];
  return {
    from,
    to,
    payments: {
      total: asNumber(payment.total), pending: asNumber(payment.pending),
      verified: asNumber(payment.verified), rejected: asNumber(payment.rejected),
      verifiedAmount: asNumber(payment.verified_amount), pendingAmount: asNumber(payment.pending_amount)
    },
    applications: {
      total: asNumber(application.total), pending: asNumber(application.pending),
      approved: asNumber(application.approved), rejected: asNumber(application.rejected),
      allocated: asNumber(application.allocated)
    },
    paymentMethods: paymentMethods.map(row => ({
      ...row, count: asNumber(row.count), amount: asNumber(row.amount)
    })),
    dailyPayments: dailyPayments.map(row => ({
      ...row, count: asNumber(row.count),
      verified_amount: asNumber(row.verified_amount),
      pending_amount: asNumber(row.pending_amount)
    }))
  };
}

(function () {
  'use strict';

  const CATEGORY_CAPACITY = {
    Single: 1,
    Double: 2,
    Deluxe: 2
  };

  const emptyStore = () => ({
    customers: [],
    rooms: [],
    reservations: [],
    payments: [],
    waitingList: []
  });

  function parseId(value, prefix) {
    const text = String(value || '');
    const raw = prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text;
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error(`Invalid ${prefix ? prefix.slice(0, -1) : 'record'} ID.`);
    }
    return id;
  }

  function nextId(items, key, prefix) {
    return items.reduce((largest, item) => {
      const current = Number(String(item[key]).replace(prefix, ''));
      return Number.isSafeInteger(current) ? Math.max(largest, current) : largest;
    }, 0) + 1;
  }

  function collection(response, endpoint) {
    if (!response || !Array.isArray(response.items)) {
      throw new Error(`${endpoint} returned an invalid collection response.`);
    }
    return response.items;
  }

  function normalizeStatus(status) {
    if (status === 'CheckedIn') return 'Checked-In';
    if (status === 'CheckedOut') return 'Checked-Out';
    return status;
  }

  function mapCustomer(customer) {
    return {
      customerId: `C-${customer.customer_id}`,
      name: customer.full_name,
      email: customer.email,
      phone: customer.phone_number,
      idDoc: customer.identity_document
    };
  }

  function mapRoom(room) {
    return {
      roomNumber: String(room.room_number),
      category: room.category,
      capacity: CATEGORY_CAPACITY[room.category] || 0,
      ratePKR: Number(room.price_per_night),
      status: room.status
    };
  }

  function mapReservation(reservation) {
    return {
      reservationId: `R-${reservation.reservation_id}`,
      customerId: `C-${reservation.customer_id}`,
      roomNumber: String(reservation.room_number),
      checkIn: reservation.check_in_date,
      checkOut: reservation.check_out_date,
      nights: Number(reservation.number_of_nights),
      totalPKR: Number(reservation.total_cost),
      status: normalizeStatus(reservation.status)
    };
  }

  function mapPayment(payment) {
    return {
      paymentId: `P-${payment.payment_id}`,
      reservationId: `R-${payment.reservation_id}`,
      amountPKR: Number(payment.amount),
      method: payment.payment_method,
      date: payment.payment_date,
      status: payment.payment_status
    };
  }

  function mapWaitingEntry(entry) {
    return {
      entryId: `W-${entry.waiting_entry_id}`,
      guestName: entry.customer_name
    };
  }

  function signalConnection(online) {
    window.dispatchEvent(new CustomEvent('luxora:connection', {
      detail: { online }
    }));
  }

  async function request(endpoint, options) {
    let response;
    try {
      response = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        ...options
      });
    } catch (error) {
      signalConnection(false);
      throw error;
    }
    signalConnection(true);

    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      throw new Error(`${endpoint} returned an invalid JSON response.`);
    }

    if (!response.ok) {
      const message = payload && typeof payload.error === 'string'
        ? payload.error
        : `${endpoint} returned HTTP ${response.status}.`;
      throw new Error(message);
    }
    return payload;
  }

  async function withResult(operation) {
    try {
      return { ok: true, data: await operation() };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : String(error)
      };
    }
  }

  const LuxoraDataService = {
    _store: emptyStore(),
    dashboard: null,

    computeNights(checkIn, checkOut) {
      if (!checkIn || !checkOut) return 0;
      const parseDate = value => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
        const time = Date.parse(`${value}T00:00:00Z`);
        return Number.isFinite(time) &&
          new Date(time).toISOString().slice(0, 10) === value
          ? time
          : NaN;
      };
      const start = parseDate(checkIn);
      const end = parseDate(checkOut);
      if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
      return Math.round((end - start) / 86400000);
    },

    async load() {
      let health;
      try {
        health = await request('/api/health');
      } catch (error) {
        signalConnection(false);
        throw error;
      }

      if (!health || health.status !== 'ok') {
        signalConnection(false);
        throw new Error('The backend health check did not report OK.');
      }
      signalConnection(true);

      const dashboard = await request('/api/dashboard');
      const customers = await request('/api/customers');
      const rooms = await request('/api/rooms');
      const reservations = await request('/api/reservations');
      const payments = await request('/api/payments');
      const waitingList = await request('/api/waiting-list');

      const nextStore = {
        customers: collection(customers, '/api/customers').map(mapCustomer),
        rooms: collection(rooms, '/api/rooms').map(mapRoom),
        reservations: collection(reservations, '/api/reservations')
          .map(mapReservation)
          .sort((a, b) => parseId(b.reservationId, 'R-') - parseId(a.reservationId, 'R-')),
        payments: collection(payments, '/api/payments').map(mapPayment),
        waitingList: collection(waitingList, '/api/waiting-list').map(mapWaitingEntry)
      };

      this.dashboard = dashboard;
      this._store = nextStore;
      return nextStore;
    },

    async checkHealth() {
      try {
        const health = await request('/api/health');
        const online = Boolean(health && health.status === 'ok');
        signalConnection(online);
        return online;
      } catch (error) {
        signalConnection(false);
        return false;
      }
    },

    getCustomers() {
      return [...this._store.customers];
    },

    getRooms() {
      return [...this._store.rooms];
    },

    getReservations() {
      return [...this._store.reservations];
    },

    getPayments() {
      return [...this._store.payments];
    },

    getWaitingList() {
      return [...this._store.waitingList];
    },

    getPaidPKR(reservationId) {
      return this._store.payments
        .filter(payment => payment.reservationId === reservationId)
        .reduce((sum, payment) => sum + payment.amountPKR, 0);
    },

    getBalancePKR(reservation) {
      if (!reservation || reservation.status === 'Cancelled') return 0;
      return Math.max(0, reservation.totalPKR - this.getPaidPKR(reservation.reservationId));
    },

    getDashboardMetrics() {
      const dashboard = this.dashboard;
      if (!dashboard || !dashboard.rooms || !dashboard.reservations || !dashboard.payments) {
        throw new Error('Dashboard data has not been loaded from the backend.');
      }

      const rooms = this._store.rooms;
      const reservations = this._store.reservations;
      const categories = ['Single', 'Double', 'Deluxe'].map(category => {
        const categoryRooms = rooms.filter(room => room.category === category);
        const categoryReservations = reservations.filter(reservation => {
          if (reservation.status === 'Cancelled') return false;
          const room = rooms.find(item => item.roomNumber === reservation.roomNumber);
          return room && room.category === category;
        });
        return {
          category,
          totalRooms: categoryRooms.length,
          availableRooms: categoryRooms.filter(room => room.status === 'Available').length,
          reservationCount: categoryReservations.length,
          revenuePKR: categoryReservations.reduce((sum, reservation) => sum + reservation.totalPKR, 0)
        };
      });

      return {
        totalRooms: Number(dashboard.rooms.total),
        availableCount: Number(dashboard.rooms.available),
        occupiedCount: Number(dashboard.rooms.occupied),
        maintenanceCount: Number(dashboard.rooms.maintenance),
        occupancyRate: Math.round(Number(dashboard.rooms.occupancy_rate)),
        totalCustomers: Number(dashboard.customers),
        activeReservations: Number(dashboard.reservations.confirmed) +
          Number(dashboard.reservations.checked_in),
        paymentsReceivedPKR: Number(dashboard.payments.total_amount),
        categories,
        statusCounts: [
          { status: 'Confirmed', count: Number(dashboard.reservations.confirmed) },
          { status: 'Checked-In', count: Number(dashboard.reservations.checked_in) },
          { status: 'Checked-Out', count: Number(dashboard.reservations.checked_out) },
          { status: 'Cancelled', count: Number(dashboard.reservations.cancelled) }
        ]
      };
    },

    async addCustomer({ name, email, phone, idDoc }) {
      return withResult(async () => {
        const customerId = nextId(this._store.customers, 'customerId', 'C-');
        const saved = await request('/api/customers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_id: customerId,
            full_name: name.trim(),
            email: email.trim(),
            phone_number: phone.trim(),
            identity_document: idDoc.trim()
          })
        });
        await this.load();
        return mapCustomer(saved);
      });
    },

    async updateCustomer(customerId, { name, email, phone, idDoc }) {
      return withResult(async () => {
        const id = parseId(customerId, 'C-');
        const saved = await request(`/api/customers/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: name.trim(),
            email: email.trim(),
            phone_number: phone.trim(),
            identity_document: idDoc.trim()
          })
        });
        await this.load();
        return mapCustomer(saved);
      });
    },

    async deleteCustomer(customerId) {
      return withResult(async () => {
        const customer = this._store.customers.find(item => item.customerId === customerId);
        if (!customer) throw new Error('Customer not found.');
        await request(`/api/customers/${parseId(customerId, 'C-')}`, { method: 'DELETE' });
        await this.load();
        return customer;
      });
    },

    async addRoom({ roomNumber, category, ratePKR, status }) {
      return withResult(async () => {
        const trimmedNumber = String(roomNumber).trim();
        if (!/^[1-9]\d*$/.test(trimmedNumber)) {
          throw new Error('Room number must be a positive whole number.');
        }
        if (status !== 'Available') {
          throw new Error('The existing API only allows new rooms to start as Available.');
        }
        const saved = await request('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            room_number: Number(trimmedNumber),
            category,
            price_per_night: Number(ratePKR),
            status: 'Available'
          })
        });
        await this.load();
        return mapRoom(saved);
      });
    },

    async updateRoom() {
      return {
        ok: false,
        message: 'Room rate and status updates are not supported by the existing API.'
      };
    },

    async searchOptimalRooms({ checkIn, checkOut, guests, category, maxBudgetPKR }) {
      return withResult(async () => {
        const nights = this.computeNights(checkIn, checkOut);
        if (nights <= 0) throw new Error('Check-out date must be after check-in date.');

        const response = await request('/api/smart-room-finder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            check_in_date: checkIn,
            check_out_date: checkOut,
            number_of_guests: Number(guests),
            maximum_budget_per_night: Number(maxBudgetPKR),
            category: category || 'Any'
          })
        });

        const matches = collection(response, '/api/smart-room-finder').map(item => {
          const room = mapRoom(item);
          room.capacity = Number(item.maximum_guests);
          const totalStayPKR = Number(item.total_cost);
          return {
            ...room,
            nights: Number(item.number_of_nights),
            totalStayPKR,
            savingsPKR: Math.max(0, Number(maxBudgetPKR) * nights - totalStayPKR),
            reasons: [item.reason]
          };
        });
        return {
          checkIn,
          checkOut,
          nights,
          guests: Number(guests),
          category: category || 'Any',
          maxBudgetPKR: Number(maxBudgetPKR),
          priority: 'lowest-cost',
          matches
        };
      });
    },

    async createReservation({ customerId, roomNumber, checkIn, checkOut }) {
      return withResult(async () => {
        const customer = this._store.customers.find(item => item.customerId === customerId);
        const room = this._store.rooms.find(item => item.roomNumber === String(roomNumber));
        if (!customer) throw new Error('Select a valid customer.');
        if (!room || room.status !== 'Available') {
          throw new Error('Selected room is not available.');
        }
        const nights = this.computeNights(checkIn, checkOut);
        if (nights <= 0) throw new Error('Check-out date must be after check-in date.');

        const reservationId = nextId(this._store.reservations, 'reservationId', 'R-');
        const saved = await request('/api/reservations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reservation_id: reservationId,
            customer_id: parseId(customerId, 'C-'),
            room_number: Number(room.roomNumber),
            check_in_date: checkIn,
            check_out_date: checkOut,
            number_of_nights: nights,
            total_cost: Number((nights * room.ratePKR).toFixed(2))
          })
        });
        await this.load();
        return mapReservation(saved);
      });
    },

    async updateReservationStatus(reservationId, nextStatus) {
      return withResult(async () => {
        const actions = {
          'Checked-In': 'check-in',
          'Checked-Out': 'check-out',
          Cancelled: 'cancel'
        };
        const action = actions[nextStatus];
        if (!action) throw new Error(`Unsupported reservation status: ${nextStatus}.`);
        await request(
          `/api/reservations/${parseId(reservationId, 'R-')}/${action}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}'
          }
        );
        await this.load();
        return this._store.reservations.find(item => item.reservationId === reservationId);
      });
    },

    async recordPayment({ reservationId, amountPKR, method, currency }) {
      return withResult(async () => {
        const reservation = this._store.reservations.find(
          item => item.reservationId === reservationId
        );
        if (!reservation) throw new Error('Select a valid reservation.');
        if (!['Cash', 'Card'].includes(method)) {
          throw new Error('The existing API supports Cash and Card payments only.');
        }

        const balancePKR = this.getBalancePKR(reservation);
        const displayedUnitInPKR = currency === 'USD' ? 278 : currency === 'AED' ? 75.7 : 1;
        const roundingTolerance = displayedUnitInPKR / 200;
        if (Math.abs(Number(amountPKR) - balancePKR) > roundingTolerance) {
          throw new Error('The existing API records one full payment per reservation; enter the full outstanding balance.');
        }

        const saved = await request(
          `/api/reservations/${parseId(reservationId, 'R-')}/payments`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              amount: Number(balancePKR.toFixed(2)),
              payment_method: method,
              payment_date: new Date().toISOString().slice(0, 10)
            })
          }
        );
        await this.load();
        return mapPayment(saved);
      });
    },

    async enqueueWaitingList({ guestName }) {
      return withResult(async () => {
        const saved = await request('/api/waiting-list', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customer_name: guestName.trim() })
        });
        await this.load();
        return mapWaitingEntry(saved);
      });
    },

    async dequeueWaitingList() {
      return {
        ok: false,
        message: 'The existing API advances the FIFO queue automatically during check-out; it has no manual remove or assign route.'
      };
    }
  };

  window.LuxoraDataService = LuxoraDataService;
})();

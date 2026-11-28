
    (function () {
      'use strict';

      /* ----------------------------------------------------------------------
         Date Helper
         ---------------------------------------------------------------------- */
      function isoOffsetDate(days) {
        const d = new Date();
        d.setDate(d.getDate() + days);
        return d.toISOString().split('T')[0];
      }

      /* ----------------------------------------------------------------------
         1. CURRENCY ENGINE (Default PKR, Live Switch to USD / AED)
         ---------------------------------------------------------------------- */
      const CURRENCY_RATES = {
        PKR: { code: 'PKR', pkrPerUnit: 1, decimals: 0 },
        USD: { code: 'USD', pkrPerUnit: 278, decimals: 2 },
        AED: { code: 'AED', pkrPerUnit: 75.7, decimals: 2 }
      };

      function fromPKR(amountPKR, targetCode) {
        const cfg = CURRENCY_RATES[targetCode] || CURRENCY_RATES.PKR;
        return Number(amountPKR || 0) / cfg.pkrPerUnit;
      }

      function toPKR(amountInCurrency, sourceCode) {
        const cfg = CURRENCY_RATES[sourceCode] || CURRENCY_RATES.PKR;
        return Number(amountInCurrency || 0) * cfg.pkrPerUnit;
      }

      function formatCurrency(amountPKR, code = UIState.currency) {
        const cfg = CURRENCY_RATES[code] || CURRENCY_RATES.PKR;
        const val = fromPKR(amountPKR, cfg.code);
        const locale = cfg.code === 'PKR' ? 'en-PK' : 'en-US';
        const formatted = val.toLocaleString(locale, {
          minimumFractionDigits: cfg.decimals,
          maximumFractionDigits: cfg.decimals
        });
        return `${cfg.code} ${formatted}`;
      }

      const LuxoraDataService = window.LuxoraDataService;
      if (!LuxoraDataService) throw new Error('Luxora API data service is not loaded.');

      /* ----------------------------------------------------------------------
         3. UI STATE & SECTION TITLES
         ---------------------------------------------------------------------- */
      const UIState = {
        activeSection: 'dashboard',
        currency: 'PKR',
        customerSearch: '',
        roomStatusFilter: 'All',
        bookingStatusFilter: 'All',
        reservationSearch: '',
        aiLastReport: null,
        pendingAiRoomBooking: null,
        activeCustomerId: null,
        pendingDeleteCustomerId: null,
        editingRoomNumber: null
      };

      const PAGE_META = {
        'dashboard': {
          title: 'Dashboard',
          subtitle: 'Room occupancy, guest arrivals, and revenue summary'
        },
        'customers': {
          title: 'Customers',
          subtitle: 'Guest directory, contact details, and stay history'
        },
        'rooms': {
          title: 'Rooms',
          subtitle: 'Room availability, categories, and nightly rates'
        },
        'room-finder': {
          title: 'AI Room Finder',
          subtitle: 'Smart room recommendation by dates, guests, and budget'
        },
        'reservations': {
          title: 'Reservations',
          subtitle: 'Bookings, check-in, check-out, and stay totals'
        },
        'payments': {
          title: 'Payments',
          subtitle: 'Recorded payments, balances, and guest receipts'
        },
        'waiting-list': {
          title: 'Waiting List',
          subtitle: 'First-in, first-out priority queue for upcoming availability'
        }
      };

      /* ----------------------------------------------------------------------
         4. INTERSECTION OBSERVER SCROLL-REVEAL (.reveal-on-scroll)
         ---------------------------------------------------------------------- */
      let scrollRevealObserver = null;

      function initScrollRevealObserver() {
        if ('IntersectionObserver' in window) {
          scrollRevealObserver = new IntersectionObserver(
            entries => {
              entries.forEach(entry => {
                if (entry.isIntersecting) {
                  entry.target.classList.add('is-visible');
                  scrollRevealObserver.unobserve(entry.target);
                }
              });
            },
            { threshold: 0.06, rootMargin: '0px 0px -16px 0px' }
          );
        }
        refreshScrollRevealElements();
      }

      function refreshScrollRevealElements() {
        const elements = document.querySelectorAll('.reveal-on-scroll');
        elements.forEach(el => {
          if (!scrollRevealObserver) {
            el.classList.add('is-visible');
            return;
          }
          if (!el.classList.contains('is-visible')) {
            scrollRevealObserver.observe(el);
          }
        });
      }

      /* ----------------------------------------------------------------------
         5. ARCHITECTURAL ROOM SVG ILLUSTRATIONS (ZERO PINK TONES)
         ---------------------------------------------------------------------- */
      function renderRoomPhoto(category) {
        const photos = {
          Single: 'room-single.jpg',
          Double: 'room-double.jpg',
          Deluxe: 'room-deluxe-bedroom.jpg'
        };
        const photo = photos[category] || photos.Single;
        return `
          <img class="room-photo" src="/assets/${photo}"
            alt="${escapeHtml(category)} room photograph"
            loading="lazy" decoding="async">
        `;
      }

      function renderArchitecturalRoomSvg(category) {
        if (category === 'Single') {
          return `
            <svg width="195" height="76" viewBox="0 0 195 76" fill="none" aria-hidden="true">
              <line x1="14" y1="62" x2="181" y2="62" stroke="#CFD7D2" stroke-width="1.5" stroke-linecap="round"/>
              <rect x="24" y="13" width="34" height="30" rx="3" fill="#FFFFFF" stroke="#83AD98" stroke-width="1.4"/>
              <line x1="41" y1="13" x2="41" y2="43" stroke="#E5EAE6" stroke-width="1.2"/>
              <line x1="24" y1="28" x2="58" y2="28" stroke="#E5EAE6" stroke-width="1.2"/>
              <rect x="74" y="30" width="70" height="32" rx="4" fill="#FFFFFF" stroke="#527F6C" stroke-width="1.6"/>
              <rect x="74" y="22" width="12" height="40" rx="2" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.5"/>
              <rect x="90" y="35" width="17" height="9" rx="2" fill="#E8F1EB" stroke="#83AD98" stroke-width="1.2"/>
              <line x1="112" y1="30" x2="112" y2="62" stroke="#E5EAE6" stroke-width="1.4"/>
              <rect x="152" y="43" width="19" height="19" rx="2" fill="#FFFFFF" stroke="#6D7873" stroke-width="1.4"/>
              <path d="M156 36h11l-2-7h-7l-2 7z" fill="#FAF8F4" stroke="#B3915B" stroke-width="1.3"/>
              <line x1="161.5" y1="36" x2="161.5" y2="43" stroke="#B3915B" stroke-width="1.3"/>
            </svg>
          `;
        }
        if (category === 'Double') {
          return `
            <svg width="195" height="76" viewBox="0 0 195 76" fill="none" aria-hidden="true">
              <line x1="14" y1="62" x2="181" y2="62" stroke="#CFD7D2" stroke-width="1.5" stroke-linecap="round"/>
              <rect x="78" y="9" width="39" height="16" rx="2" fill="#FFFFFF" stroke="#B3915B" stroke-width="1.3"/>
              <circle cx="97.5" cy="17" r="3.6" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.1"/>
              <rect x="25" y="43" width="18" height="19" rx="2" fill="#FFFFFF" stroke="#6D7873" stroke-width="1.4"/>
              <line x1="34" y1="35" x2="34" y2="43" stroke="#527F6C" stroke-width="1.3"/>
              <circle cx="34" cy="32" r="3.6" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.2"/>
              <rect x="50" y="30" width="95" height="32" rx="4" fill="#FFFFFF" stroke="#527F6C" stroke-width="1.6"/>
              <rect x="58" y="22" width="79" height="8" rx="2" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.4"/>
              <rect x="63" y="34" width="29" height="9" rx="2" fill="#E8F1EB" stroke="#83AD98" stroke-width="1.2"/>
              <rect x="103" y="34" width="29" height="9" rx="2" fill="#E8F1EB" stroke="#83AD98" stroke-width="1.2"/>
              <line x1="50" y1="47" x2="145" y2="47" stroke="#E5EAE6" stroke-width="1.4"/>
              <rect x="152" y="43" width="18" height="19" rx="2" fill="#FFFFFF" stroke="#6D7873" stroke-width="1.4"/>
              <line x1="161" y1="35" x2="161" y2="43" stroke="#527F6C" stroke-width="1.3"/>
              <circle cx="161" cy="32" r="3.6" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.2"/>
            </svg>
          `;
        }
        return `
          <svg width="195" height="76" viewBox="0 0 195 76" fill="none" aria-hidden="true">
            <line x1="14" y1="62" x2="181" y2="62" stroke="#CFD7D2" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M46 62V22a24 24 0 0 1 48 0v40" stroke="#E2D7C1" stroke-width="1.5" fill="#FAF8F4"/>
            <circle cx="70" cy="15" r="4" stroke="#B3915B" stroke-width="1.3" fill="#FFFFFF"/>
            <rect x="30" y="31" width="80" height="31" rx="4" fill="#FFFFFF" stroke="#527F6C" stroke-width="1.6"/>
            <rect x="36" y="21" width="68" height="10" rx="2.5" fill="#FAF8F4" stroke="#B3915B" stroke-width="1.4"/>
            <rect x="41" y="35" width="26" height="9" rx="2" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.2"/>
            <rect x="74" y="35" width="26" height="9" rx="2" fill="#E8F1EB" stroke="#527F6C" stroke-width="1.2"/>
            <line x1="30" y1="48" x2="110" y2="48" stroke="#B3915B" stroke-width="1.3" opacity="0.72"/>
            <rect x="122" y="42" width="49" height="20" rx="4" fill="#FFFFFF" stroke="#527F6C" stroke-width="1.5"/>
            <rect x="126" y="36" width="41" height="6" rx="2" fill="#E8F1EB" stroke="#83AD98" stroke-width="1.2"/>
            <line x1="146" y1="11" x2="146" y2="23" stroke="#B3915B" stroke-width="1.3"/>
            <path d="M139 28h14l-3-5h-8l-3 5z" fill="#FAF8F4" stroke="#B3915B" stroke-width="1.3"/>
          </svg>
        `;
      }

      /* ----------------------------------------------------------------------
         6. TOASTS, BADGES & LOOKUP HELPERS
         ---------------------------------------------------------------------- */
      function showToast(message, tone = 'sage') {
        const stack = document.getElementById('toastStack');
        const el = document.createElement('div');
        el.className = 'toast-item' + (tone === 'amber' ? ' amber' : '');
        el.setAttribute('role', 'status');

        const text = document.createElement('span');
        text.textContent = message;

        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = '✕';
        close.setAttribute('aria-label', 'Dismiss');
        close.style.cssText = 'background:none;border:none;color:var(--text-secondary);cursor:pointer;font-size:0.8rem;';
        close.addEventListener('click', () => el.remove());

        el.appendChild(text);
        el.appendChild(close);
        stack.appendChild(el);

        setTimeout(() => {
          if (el.parentNode) el.remove();
        }, 4000);
      }

      function renderStatusBadge(status) {
        const label = escapeHtml(status);
        if (status === 'Available' || status === 'Confirmed' || status === 'Checked-In') {
          return `<span class="badge badge-sage">${label}</span>`;
        }
        if (status === 'Maintenance' || status === 'Cancelled') {
          return `<span class="badge badge-amber">${label}</span>`;
        }
        return `<span class="badge badge-slate">${label}</span>`;
      }

      function escapeHtml(value) {
        return String(value == null ? '' : value)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function getInitials(name) {
        return name
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map(w => w[0].toUpperCase())
          .join('');
      }

      function getCustomerById(customerId) {
        return (
          LuxoraDataService.getCustomers().find(c => c.customerId === customerId) || {
            customerId,
            name: 'Customer unavailable',
            email: '—',
            phone: '—',
            idDoc: '—'
          }
        );
      }

      function getRoomByNumber(roomNumber) {
        return (
          LuxoraDataService.getRooms().find(r => r.roomNumber === roomNumber) || {
            roomNumber,
            category: 'Unknown',
            capacity: 0,
            ratePKR: 0,
            status: 'Unknown'
          }
        );
      }

      /* ----------------------------------------------------------------------
         7. SECTION RENDERERS
         ---------------------------------------------------------------------- */

      /* --- 7.1 DASHBOARD --- */
      function renderDashboard() {
        const m = LuxoraDataService.getDashboardMetrics();

        // Row 1: 4 Equal-Height KPI Cards
        document.getElementById('dashboardKpiRow').innerHTML = `
          <article class="card hoverable kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Rooms</span>
              <span class="kpi-icon" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 20v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8"/><path d="M5 10V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/>
                </svg>
              </span>
            </div>
            <div class="kpi-number">${m.totalRooms}</div>
            <div class="kpi-meta tabular">
              <strong>${m.availableCount}</strong> Available ·
              <strong>${m.occupiedCount}</strong> Occupied ·
              <strong>${m.maintenanceCount}</strong> Maint.
            </div>
          </article>

          <article class="card hoverable kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Customers</span>
              <span class="kpi-icon" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="9" cy="7" r="4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                </svg>
              </span>
            </div>
            <div class="kpi-number">${m.totalCustomers}</div>
            <div class="kpi-meta">Registered customer profiles</div>
          </article>

          <article class="card hoverable kpi-card gold-accent">
            <div class="kpi-top">
              <span class="kpi-label">Reservations</span>
              <span class="kpi-icon" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
                </svg>
              </span>
            </div>
            <div class="kpi-number">${m.activeReservations}</div>
            <div class="kpi-meta tabular">${m.occupancyRate}% current occupancy rate</div>
          </article>

          <article class="card hoverable kpi-card gold-accent">
            <div class="kpi-top">
              <span class="kpi-label">Payments Received</span>
              <span class="kpi-icon" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>
                </svg>
              </span>
            </div>
            <div class="kpi-number">${formatCurrency(m.paymentsReceivedPKR)}</div>
            <div class="kpi-meta tabular">${LuxoraDataService.getPayments().length} completed payments</div>
          </article>
        `;

        // Row 2 Card 1: Room Occupancy & Status SVG Donut + Category Breakdown
        document.getElementById('dashRoomsTotalBadge').textContent = `${m.totalRooms} Rooms`;
        const r = 58;
        const circ = 2 * Math.PI * r;
        const total = Math.max(1, m.totalRooms);
        const occArc = (m.occupiedCount / total) * circ;
        const availArc = (m.availableCount / total) * circ;
        const maintArc = (m.maintenanceCount / total) * circ;

        document.getElementById('dashOccupancyChartBody').innerHTML = `
          <div class="donut-layout">
            <div class="donut-box">
              <svg width="164" height="164" viewBox="0 0 164 164" role="img" aria-label="Room Occupancy Chart">
                <circle cx="82" cy="82" r="${r}" fill="none" stroke="#EEF2EF" stroke-width="17" />
                <circle class="donut-seg" cx="82" cy="82" r="${r}" fill="none" stroke="#495651" stroke-width="17"
                  stroke-dasharray="${occArc} ${circ}" stroke-dashoffset="0"
                  transform="rotate(-90 82 82)"
                  data-val="${m.occupancyRate}%" data-lbl="Occupied" />
                <circle class="donut-seg" cx="82" cy="82" r="${r}" fill="none" stroke="#527F6C" stroke-width="17"
                  stroke-dasharray="${availArc} ${circ}" stroke-dashoffset="${-occArc}"
                  transform="rotate(-90 82 82)"
                  data-val="${Math.round((m.availableCount / total) * 100)}%" data-lbl="Available" />
                <circle class="donut-seg" cx="82" cy="82" r="${r}" fill="none" stroke="#B3915B" stroke-width="17"
                  stroke-dasharray="${maintArc} ${circ}" stroke-dashoffset="${-(occArc + availArc)}"
                  transform="rotate(-90 82 82)"
                  data-val="${Math.round((m.maintenanceCount / total) * 100)}%" data-lbl="Maintenance" />
              </svg>
              <div class="donut-center-text">
                <span id="dashDonutBig" class="font-mono" style="font-size:1.38rem;font-weight:600;line-height:1.1;">${m.occupancyRate}%</span>
                <span id="dashDonutSub" style="font-size:0.66rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-secondary);margin-top:3px;">Occupied</span>
              </div>
            </div>

            <div class="donut-legend-list">
              <div class="legend-pill-row">
                <span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#495651;margin-right:8px;"></span>Occupied</span>
                <strong class="font-mono">${m.occupiedCount} (${Math.round((m.occupiedCount / total) * 100)}%)</strong>
              </div>
              <div class="legend-pill-row">
                <span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#527F6C;margin-right:8px;"></span>Available</span>
                <strong class="font-mono">${m.availableCount} (${Math.round((m.availableCount / total) * 100)}%)</strong>
              </div>
              <div class="legend-pill-row">
                <span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#B3915B;margin-right:8px;"></span>Maintenance</span>
                <strong class="font-mono">${m.maintenanceCount} (${Math.round((m.maintenanceCount / total) * 100)}%)</strong>
              </div>
            </div>
          </div>

          <div class="cat-breakdown-strip">
            ${m.categories.map(c => `
              <div class="cat-mini-box">
                <div style="display:flex;justify-content:space-between;font-size:0.75rem;font-weight:700;">
                  <span>${c.category}</span>
                  <span class="font-mono" style="color:var(--sage-primary);">${c.availableRooms}/${c.totalRooms}</span>
                </div>
                <div style="height:5px;background:var(--border-hairline);border-radius:99px;overflow:hidden;margin-top:6px;">
                  <div style="height:100%;width:${c.totalRooms ? Math.round((c.availableRooms / c.totalRooms) * 100) : 0}%;background:var(--sage-primary);"></div>
                </div>
                <div style="font-size:0.67rem;color:var(--text-secondary);margin-top:4px;">Available</div>
              </div>
            `).join('')}
          </div>
        `;

        document.querySelectorAll('.donut-seg').forEach(seg => {
          seg.addEventListener('mouseenter', () => {
            document.getElementById('dashDonutBig').textContent = seg.getAttribute('data-val');
            document.getElementById('dashDonutSub').textContent = seg.getAttribute('data-lbl');
          });
          seg.addEventListener('mouseleave', () => {
            document.getElementById('dashDonutBig').textContent = `${m.occupancyRate}%`;
            document.getElementById('dashDonutSub').textContent = 'Occupied';
          });
        });

        // Row 2 Card 2: Revenue & Reservations by Category Proportional SVG Bar Chart
        document.getElementById('dashRevenueCurrencyBadge').textContent = UIState.currency;
        const maxRev = Math.max(1, ...m.categories.map(c => c.revenuePKR));
        const barColors = { Single: '#83AD98', Double: '#527F6C', Deluxe: '#B3915B' };

        document.getElementById('dashCategoryChartBody').innerHTML = `
          <div>
            <svg width="100%" height="156" viewBox="0 0 380 156" role="img" aria-label="Revenue by Room Category Bar Chart">
              <line x1="20" y1="126" x2="360" y2="126" stroke="#E5EAE6" stroke-width="1.2" />
              <line x1="20" y1="76" x2="360" y2="76" stroke="#E5EAE6" stroke-width="1" stroke-dasharray="3 3" />
              <line x1="20" y1="28" x2="360" y2="28" stroke="#E5EAE6" stroke-width="1" stroke-dasharray="3 3" />
              ${m.categories.map((cat, idx) => {
                const slotX = 48 + idx * 108;
                const barH = Math.max(8, Math.round((cat.revenuePKR / maxRev) * 86));
                const barY = 126 - barH;
                return `
                  <g>
                    <rect x="${slotX}" y="${barY}" width="58" height="${barH}" rx="6" fill="${barColors[cat.category]}" />
                    <text x="${slotX + 29}" y="${barY - 7}" text-anchor="middle" fill="#26312D" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">
                      ${formatCurrency(cat.revenuePKR)}
                    </text>
                    <text x="${slotX + 29}" y="144" text-anchor="middle" fill="#6D7873" font-family="Plus Jakarta Sans, sans-serif" font-size="11.5" font-weight="600">
                      ${cat.category} (${cat.reservationCount})
                    </text>
                  </g>
                `;
              }).join('')}
            </svg>
          </div>

          <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border-hairline);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            ${m.statusCounts.map(st => {
              const cls = (st.status === 'Confirmed' || st.status === 'Checked-In')
                ? 'badge-sage'
                : st.status === 'Cancelled'
                ? 'badge-amber'
                : 'badge-slate';
              return `<span class="badge ${cls} font-mono">${st.status}: ${st.count}</span>`;
            }).join('')}
          </div>
        `;

        // Row 3: Recent Reservations Table
        const recent = LuxoraDataService.getReservations().slice(0, 5);
        const recentWrap = document.getElementById('dashRecentReservations');
        if (recent.length === 0) {
          recentWrap.innerHTML = '<div class="empty-state">No reservations found.</div>';
          return;
        }

        recentWrap.innerHTML = `
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Room</th>
                <th>Stay Dates</th>
                <th>Total</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${recent.map(res => {
                const cust = getCustomerById(res.customerId);
                const room = getRoomByNumber(res.roomNumber);
                let actionHtml = '<span style="font-size:0.74rem;color:var(--text-muted);">Closed</span>';
                if (res.status === 'Confirmed') {
                  actionHtml = `<button type="button" class="btn btn-sage btn-sm" data-status-res-id="${res.reservationId}" data-next-res-status="Checked-In">Check In</button>`;
                } else if (res.status === 'Checked-In') {
                  actionHtml = `<button type="button" class="btn btn-outline btn-sm" data-status-res-id="${res.reservationId}" data-next-res-status="Checked-Out">Check Out</button>`;
                }
                return `
                  <tr>
                    <td class="font-mono" style="font-weight:600;">${res.reservationId}</td>
                    <td style="font-weight:600;">${escapeHtml(cust.name)}</td>
                    <td>Room ${escapeHtml(res.roomNumber)} <span style="color:var(--text-secondary);font-size:0.75rem;">(${escapeHtml(room.category)})</span></td>
                    <td class="font-mono" style="font-size:0.76rem;">${escapeHtml(res.checkIn)} → ${escapeHtml(res.checkOut)}</td>
                    <td class="font-mono" style="font-weight:600;">${formatCurrency(res.totalPKR)}</td>
                    <td>${renderStatusBadge(res.status)}</td>
                    <td>${actionHtml}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `;
      }

      /* --- 7.2 CUSTOMERS --- */
      function renderCustomers() {
        const all = LuxoraDataService.getCustomers();
        const q = UIState.customerSearch.trim().toLowerCase();
        const filtered = all.filter(c => {
          if (!q) return true;
          return (
            c.name.toLowerCase().includes(q) ||
            c.customerId.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.idDoc.toLowerCase().includes(q)
          );
        });

        document.getElementById('customersSubtitle').textContent =
          `Showing ${filtered.length} of ${all.length} customers`;

        const container = document.getElementById('customersTableContainer');
        if (filtered.length === 0) {
          container.innerHTML = '<div class="empty-state">No customers match your search.</div>';
          return;
        }

        const allReservations = LuxoraDataService.getReservations();
        container.innerHTML = `
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>CNIC / Passport</th>
                <th>Stays</th>
                <th>Total Spend</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(cust => {
                const stays = allReservations.filter(r => r.customerId === cust.customerId);
                const spendPKR = stays
                  .filter(r => r.status !== 'Cancelled')
                  .reduce((sum, r) => sum + Number(r.totalPKR), 0);

                return `
                  <tr class="reveal-on-scroll">
                    <td>
                      <div class="guest-row-flex">
                        <div class="avatar-pill">${escapeHtml(getInitials(cust.name))}</div>
                        <div>
                          <div style="font-weight:600;">${escapeHtml(cust.name)}</div>
                          <div class="font-mono" style="font-size:0.72rem;color:var(--text-secondary);">${cust.customerId}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>${escapeHtml(cust.email)}</div>
                      <div class="font-mono" style="font-size:0.74rem;color:var(--text-secondary);">${escapeHtml(cust.phone)}</div>
                    </td>
                    <td class="font-mono" style="font-size:0.78rem;">${escapeHtml(cust.idDoc)}</td>
                    <td class="font-mono">${stays.length}</td>
                    <td class="font-mono" style="font-weight:600;">${formatCurrency(spendPKR)}</td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-outline btn-sm" data-view-customer="${cust.customerId}">View</button>
                          <button type="button" class="btn btn-outline btn-sm" data-edit-customer="${cust.customerId}">Edit</button>
                        <button type="button" class="btn btn-amber btn-sm" data-delete-customer="${cust.customerId}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `;
      }

      function openViewCustomerModal(customerId) {
        const cust = getCustomerById(customerId);
        UIState.activeCustomerId = customerId;
        document.getElementById('btnBookFromCustomerModal').hidden = false;

        document.getElementById('viewCustModalTitle').textContent = cust.name;
        document.getElementById('viewCustModalSubtitle').textContent = `${cust.customerId} · CNIC/Passport: ${cust.idDoc}`;

        const stays = LuxoraDataService.getReservations().filter(r => r.customerId === customerId);
        const totalSpendPKR = stays
          .filter(r => r.status !== 'Cancelled')
          .reduce((s, r) => s + Number(r.totalPKR), 0);

        document.getElementById('viewCustomerModalBody').innerHTML = `
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:14px;background:var(--bg-subtle);border-radius:var(--radius-md);margin-bottom:16px;">
            <div>
              <div style="font-size:0.7rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Email</div>
              <div style="font-size:0.84rem;font-weight:500;margin-top:2px;">${escapeHtml(cust.email)}</div>
            </div>
            <div>
              <div style="font-size:0.7rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Phone</div>
              <div class="font-mono" style="font-size:0.82rem;margin-top:2px;">${escapeHtml(cust.phone)}</div>
            </div>
            <div>
              <div style="font-size:0.7rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Reservations</div>
              <div class="font-mono" style="font-size:0.92rem;font-weight:600;margin-top:2px;">${stays.length}</div>
            </div>
            <div>
              <div style="font-size:0.7rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">Total Spend</div>
              <div class="font-mono" style="font-size:0.92rem;font-weight:600;color:var(--sage-primary);margin-top:2px;">${formatCurrency(totalSpendPKR)}</div>
            </div>
          </div>

          <h4 style="font-size:0.82rem;font-weight:700;margin-bottom:8px;">Stay History</h4>
          ${
            stays.length === 0
              ? '<div class="empty-state" style="padding:18px;border:1px dashed var(--border-hairline);border-radius:var(--radius-md);">No reservations recorded for this customer yet.</div>'
              : `
                <div class="table-wrap" style="border:1px solid var(--border-hairline);border-radius:var(--radius-md);">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Room</th>
                        <th>Dates</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${stays.map(s => `
                        <tr>
                          <td class="font-mono" style="font-weight:600;">${escapeHtml(s.reservationId)}</td>
                          <td>Room ${escapeHtml(s.roomNumber)}</td>
                          <td class="font-mono" style="font-size:0.74rem;">${escapeHtml(s.checkIn)} → ${escapeHtml(s.checkOut)}</td>
                          <td class="font-mono">${formatCurrency(s.totalPKR)}</td>
                          <td>${renderStatusBadge(s.status)}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              `
          }
        `;

        document.getElementById('viewCustomerModal').classList.add('open');
      }

      function openEditCustomerModal(customerId) {
        const cust = getCustomerById(customerId);
        UIState.activeCustomerId = customerId;
        document.getElementById('viewCustModalTitle').textContent = `Edit ${cust.name}`;
        document.getElementById('viewCustModalSubtitle').textContent =
          `${cust.customerId} · Update customer details`;
        document.getElementById('btnBookFromCustomerModal').hidden = true;
        document.getElementById('viewCustomerModalBody').innerHTML = `
          <form id="editCustomerForm" class="form-stack" novalidate>
            <div class="field">
              <label class="label" for="editCustNameInput">Full Name</label>
              <input type="text" id="editCustNameInput" class="input" value="${escapeHtml(cust.name)}" required />
            </div>
            <div class="field">
              <label class="label" for="editCustEmailInput">Email</label>
              <input type="email" id="editCustEmailInput" class="input" value="${escapeHtml(cust.email)}" required />
            </div>
            <div class="field">
              <label class="label" for="editCustPhoneInput">Phone Number</label>
              <input type="tel" id="editCustPhoneInput" class="input" value="${escapeHtml(cust.phone)}" required />
            </div>
            <div class="field">
              <label class="label" for="editCustIdDocInput">CNIC / Passport</label>
              <input type="text" id="editCustIdDocInput" class="input" value="${escapeHtml(cust.idDoc)}" required />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Save Changes</button>
          </form>
        `;
        document.getElementById('viewCustomerModal').classList.add('open');
      }

      function openConfirmDeleteModal(customerId) {
        const cust = getCustomerById(customerId);
        UIState.pendingDeleteCustomerId = customerId;
        document.getElementById('confirmDelMessage').textContent =
          `Are you sure you want to delete ${cust.name} (${cust.customerId}) from the customer directory?`;
        document.getElementById('confirmDeleteModal').classList.add('open');
      }

      /* --- 7.3 ROOMS (Strictly 'Room 101', 'Room 102', etc.) --- */
      function renderRooms() {
        const all = LuxoraDataService.getRooms();
        const filtered = all.filter(room =>
          UIState.roomStatusFilter === 'All' ? true : room.status === UIState.roomStatusFilter
        );

        document.getElementById('roomsCountSummary').textContent =
          `Showing ${filtered.length} of ${all.length} rooms`;

        const grid = document.getElementById('roomsGridContainer');
        if (filtered.length === 0) {
          grid.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">No rooms match the selected status filter.</div>';
          return;
        }

        grid.innerHTML = filtered.map((room, idx) => {
          const catBadge = room.category === 'Deluxe'
            ? '<span class="badge badge-gold">Deluxe</span>'
            : `<span class="badge badge-slate">${escapeHtml(room.category)}</span>`;

          return `
            <article class="card hoverable room-card reveal-on-scroll" style="--reveal-delay: ${(idx % 4) * 55}ms;">
              <div class="room-art-box">
                ${renderRoomPhoto(room.category)}
              </div>
              <div class="room-card-body">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                  <div>
                    <div class="font-mono" style="font-size:1.05rem;font-weight:600;">Room ${escapeHtml(room.roomNumber)}</div>
                    <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:2px;">
                      Capacity: ${room.capacity} ${room.capacity === 1 ? 'Guest' : 'Guests'}
                    </div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
                    ${catBadge}
                    ${renderStatusBadge(room.status)}
                  </div>
                </div>

                <div class="room-card-footer">
                  <div>
                    <div class="font-mono" style="font-size:1.02rem;font-weight:600;">${formatCurrency(room.ratePKR)}</div>
                    <div style="font-size:0.7rem;color:var(--text-secondary);">per night</div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-room="${room.roomNumber}">
                      Edit Rate / Status
                    </button>
                    ${
                      room.status === 'Available'
                        ? `<button type="button" class="btn btn-primary btn-sm" data-book-room-num="${room.roomNumber}">Book</button>`
                        : ''
                    }
                  </div>
                </div>
              </div>
            </article>
          `;
        }).join('');
      }

      function openEditRoomModal(roomNumber) {
        const room = getRoomByNumber(roomNumber);
        UIState.editingRoomNumber = roomNumber;
        document.getElementById('editRoomModalTitle').textContent = `Edit Room ${room.roomNumber}`;
        document.getElementById('editRoomModalSub').textContent =
          'The existing API does not support editing rooms; these values are read-only.';
        document.getElementById('editRoomRateLabel').textContent = `Rate per Night (${UIState.currency})`;

        const convertedRate = fromPKR(room.ratePKR, UIState.currency);
        document.getElementById('editRoomRateInput').value =
          UIState.currency === 'PKR' ? Math.round(convertedRate) : convertedRate.toFixed(2);
        document.getElementById('editRoomStatusSelect').value = room.status;
        document.getElementById('editRoomRateInput').disabled = true;
        document.getElementById('editRoomStatusSelect').disabled = true;
        document.getElementById('btnSubmitEditRoom').disabled = true;

        document.getElementById('editRoomModal').classList.add('open');
      }

      /* --- 7.4 AI ROOM FINDER (BRIGHT CHAMPAGNE IVORY & WHITE) --- */
      function syncAiBudgetControls(fromSlider = false) {
        const numInput = document.getElementById('aiBudgetNumeric');
        const slider = document.getElementById('aiBudgetSlider');
        const preview = document.getElementById('aiBudgetPreview');
        const label = document.getElementById('aiBudgetLabel');

        label.textContent = `Max Budget Per Night (${UIState.currency})`;

        const maxVal = Math.round(fromPKR(500000, UIState.currency));
        const minVal = Math.max(10, Math.round(fromPKR(10000, UIState.currency)));
        const stepVal = UIState.currency === 'PKR' ? 2500 : 10;

        slider.min = minVal;
        slider.max = maxVal;
        slider.step = stepVal;

        if (fromSlider) {
          numInput.value = slider.value;
        } else {
          const current = Number(numInput.value) || minVal;
          slider.value = Math.min(maxVal, Math.max(minVal, current));
        }

        const budgetPKR = toPKR(Number(numInput.value) || 0, UIState.currency);
        preview.textContent = formatCurrency(budgetPKR);
      }

      function renderScoreRingSvg(rank) {
        const r = 25;
        const c = 2 * Math.PI * r;
        const offset = 0;
        return `
          <div class="score-ring-box" title="Uniform Cost Search rank ${rank}">
            <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="${r}" fill="none" stroke="#E5EAE6" stroke-width="5" />
              <circle cx="32" cy="32" r="${r}" fill="none" stroke="#527F6C" stroke-width="5"
                stroke-linecap="round"
                stroke-dasharray="${c}" stroke-dashoffset="${offset}"
                transform="rotate(-90 32 32)" />
            </svg>
            <div class="score-ring-center">
              <span class="font-mono" style="font-size:0.84rem;font-weight:700;color:var(--sage-deep);">#${rank}</span>
              <span style="font-size:0.55rem;font-weight:700;text-transform:uppercase;color:var(--text-secondary);margin-top:2px;">UCS</span>
            </div>
          </div>
        `;
      }

      function renderAiResultsStage() {
        const stage = document.getElementById('aiResultsStage');
        if (!UIState.aiLastReport) {
          stage.innerHTML = `
            <div class="card empty-state" style="padding:48px 24px;">
              <div style="width:44px;height:44px;border-radius:12px;background:var(--champagne-tint);border:1px solid var(--champagne-border);color:var(--gold-primary);display:inline-flex;align-items:center;justify-content:center;font-size:1.1rem;margin-bottom:12px;">
                ✦
              </div>
              <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">Ready to Recommend Rooms</div>
              <p style="max-width:430px;margin:6px auto 0;">
                Enter your check-in date, check-out date, guest count, and maximum budget, then click <strong>Find Best Rooms</strong>.
              </p>
            </div>
          `;
          return;
        }

        const report = UIState.aiLastReport;
        if (report.matches.length === 0) {
          stage.innerHTML = `
            <div class="card empty-state" style="padding:44px 24px;">
              <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">No Rooms Match These Criteria</div>
              <p style="max-width:450px;margin:6px auto 0;">
                No available rooms fit <strong>${report.guests} ${report.guests === 1 ? 'guest' : 'guests'}</strong> within <strong>${formatCurrency(report.maxBudgetPKR)} per night</strong> for ${report.nights} ${report.nights === 1 ? 'night' : 'nights'}. Try increasing the budget slider or selecting "Any Category".
              </p>
            </div>
          `;
          return;
        }

        stage.innerHTML = report.matches.map((room, idx) => {
          const isBest = idx === 0;
          return `
            <article class="ranked-room-card ${isBest ? 'best-match' : ''}">
              <div class="ranked-room-top">
                <div class="ranked-room-image">
                  ${renderRoomPhoto(room.category)}
                </div>

                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                    ${
                      isBest
                        ? '<span class="badge badge-gold">★ #1 Best Match</span>'
                        : `<span class="badge badge-sage font-mono">#${idx + 1}</span>`
                    }
                    <span class="badge badge-slate">${escapeHtml(room.category)} · Max ${room.capacity} Guests</span>
                  </div>

                  <h3 class="font-mono" style="font-size:1.18rem;font-weight:600;">
                    Room ${escapeHtml(room.roomNumber)}
                  </h3>

                  <p style="font-size:0.82rem;color:var(--text-secondary);margin-top:4px;">
                    Rate: <strong class="font-mono" style="color:var(--text-primary);">${formatCurrency(room.ratePKR)}</strong> / night × ${report.nights} ${report.nights === 1 ? 'night' : 'nights'} ·
                    <span style="color:var(--sage-primary);font-weight:600;">Saves ${formatCurrency(room.savingsPKR)} under budget</span>
                  </p>
                </div>

                <div style="display:flex;align-items:center;gap:14px;justify-content:flex-end;">
                  ${renderScoreRingSvg(idx + 1)}
                  <div style="text-align:right;">
                    <div style="font-size:0.68rem;font-weight:700;text-transform:uppercase;color:var(--text-secondary);">Total Stay Cost</div>
                    <div class="font-mono" style="font-size:1.28rem;font-weight:600;color:var(--text-primary);">${formatCurrency(room.totalStayPKR)}</div>
                  </div>
                </div>
              </div>

              <div class="rationale-footer">
                <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                  ${room.reasons.map(reason => `<span class="rationale-chip">✓ ${escapeHtml(reason)}</span>`).join('')}
                </div>

                <button
                  type="button"
                  class="btn ${isBest ? 'btn-gold' : 'btn-primary'} btn-sm"
                  data-ai-book-room="${room.roomNumber}"
                  data-ai-checkin="${report.checkIn}"
                  data-ai-checkout="${report.checkOut}">
                  Book Room
                </button>
              </div>
            </article>
          `;
        }).join('');
      }

      function openAiBookRoomModal(roomNumber, checkIn, checkOut) {
        const room = getRoomByNumber(roomNumber);
        const nights = LuxoraDataService.computeNights(checkIn, checkOut);
        const totalPKR = nights * room.ratePKR;

        UIState.pendingAiRoomBooking = { roomNumber, checkIn, checkOut, nights, totalPKR };

        document.getElementById('aiBookModalSub').textContent =
          `Room ${room.roomNumber} (${room.category}) · ${checkIn} to ${checkOut}`;

        document.getElementById('aiBookSummaryBox').innerHTML = `
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-secondary);">
            <span>Room</span>
            <strong style="color:var(--text-primary);">Room ${escapeHtml(room.roomNumber)} (${escapeHtml(room.category)})</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-secondary);">
            <span>Duration</span>
            <span class="font-mono">${nights} ${nights === 1 ? 'Night' : 'Nights'} × ${formatCurrency(room.ratePKR)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.92rem;font-weight:700;padding-top:6px;border-top:1px solid var(--border-hairline);">
            <span>Total Stay Cost</span>
            <span class="font-mono" style="color:var(--sage-primary);">${formatCurrency(totalPKR)}</span>
          </div>
        `;

        const select = document.getElementById('aiBookCustomerSelect');
        select.innerHTML = LuxoraDataService.getCustomers().map(c =>
          `<option value="${escapeHtml(c.customerId)}">${escapeHtml(c.name)} (${escapeHtml(c.customerId)})</option>`
        ).join('');

        document.getElementById('aiBookRoomModal').classList.add('open');
      }

      /* --- 7.5 RESERVATIONS --- */
      function syncReservationFormDropdowns(selectedRoom = null, selectedCustomer = null) {
        const custSel = document.getElementById('bookingGuestSelect');
        const roomSel = document.getElementById('bookingRoomSelect');

        const prevCust = selectedCustomer || custSel.value;
        const prevRoom = selectedRoom || roomSel.value;

        const customers = LuxoraDataService.getCustomers();
        custSel.innerHTML = customers.map(c =>
          `<option value="${escapeHtml(c.customerId)}">${escapeHtml(c.name)} (${escapeHtml(c.customerId)})</option>`
        ).join('');
        if (prevCust && customers.some(c => c.customerId === prevCust)) {
          custSel.value = prevCust;
        }

        const availRooms = LuxoraDataService.getRooms().filter(r => r.status === 'Available');
        if (availRooms.length === 0) {
          roomSel.innerHTML = '<option value="">No available rooms</option>';
        } else {
          roomSel.innerHTML = availRooms.map(r =>
            `<option value="${escapeHtml(r.roomNumber)}">Room ${escapeHtml(r.roomNumber)} — ${escapeHtml(r.category)} (${formatCurrency(r.ratePKR)}/night)</option>`
          ).join('');
          if (prevRoom && availRooms.some(r => r.roomNumber === prevRoom)) {
            roomSel.value = prevRoom;
          }
        }
        updateReservationCostCalculator();
      }

      function updateReservationCostCalculator() {
        const box = document.getElementById('bookingCostCalculator');
        const roomNumber = document.getElementById('bookingRoomSelect').value;
        const checkIn = document.getElementById('bookingCheckInInput').value;
        const checkOut = document.getElementById('bookingCheckOutInput').value;
        const room = LuxoraDataService.getRooms().find(r => r.roomNumber === roomNumber);
        const nights = LuxoraDataService.computeNights(checkIn, checkOut);

        if (!room) {
          box.innerHTML = '<div style="font-size:0.8rem;color:var(--text-secondary);">Select an available room to calculate stay total.</div>';
          return;
        }
        if (nights <= 0) {
          box.innerHTML = '<div style="font-size:0.8rem;color:var(--amber-text);font-weight:600;">Check-out date must be after check-in date.</div>';
          return;
        }

        const totalPKR = nights * room.ratePKR;
        box.innerHTML = `
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-secondary);">
            <span>Nights</span>
            <strong class="font-mono" style="color:var(--text-primary);">${nights} ${nights === 1 ? 'Night' : 'Nights'}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-secondary);">
            <span>Nightly Rate (Room ${room.roomNumber})</span>
            <span class="font-mono">${formatCurrency(room.ratePKR)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.94rem;font-weight:700;padding-top:6px;border-top:1px solid var(--border-hairline);">
            <span>Total Cost</span>
            <span class="font-mono" style="color:var(--sage-primary);">${formatCurrency(totalPKR)}</span>
          </div>
        `;
      }

      function renderReservations() {
        const all = LuxoraDataService.getReservations();
        const q = UIState.reservationSearch.trim().toLowerCase();

        const filtered = all.filter(res => {
          const statOk = UIState.bookingStatusFilter === 'All' || res.status === UIState.bookingStatusFilter;
          if (!statOk) return false;
          if (!q) return true;
          const cust = getCustomerById(res.customerId);
          return (
            res.reservationId.toLowerCase().includes(q) ||
            res.roomNumber.toLowerCase().includes(q) ||
            cust.name.toLowerCase().includes(q)
          );
        });

        document.getElementById('bookingsCountSubtitle').textContent =
          `Showing ${filtered.length} of ${all.length} reservations`;

        const container = document.getElementById('bookingsTableContainer');
        if (filtered.length === 0) {
          container.innerHTML = '<div class="empty-state">No reservations match your filter.</div>';
          return;
        }

        container.innerHTML = `
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Room</th>
                <th>Stay Dates</th>
                <th>Total &amp; Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(res => {
                const cust = getCustomerById(res.customerId);
                const room = getRoomByNumber(res.roomNumber);
                const balPKR = LuxoraDataService.getBalancePKR(res);

                const actions = [];
                if (res.status === 'Confirmed') {
                  actions.push(`<button type="button" class="btn btn-sage btn-sm" data-status-res-id="${res.reservationId}" data-next-res-status="Checked-In">Check In</button>`);
                  actions.push(`<button type="button" class="btn btn-amber btn-sm" data-status-res-id="${res.reservationId}" data-next-res-status="Cancelled">Cancel</button>`);
                } else if (res.status === 'Checked-In') {
                  actions.push(`<button type="button" class="btn btn-primary btn-sm" data-status-res-id="${res.reservationId}" data-next-res-status="Checked-Out">Check Out</button>`);
                } else {
                  actions.push('<span style="font-size:0.74rem;color:var(--text-muted);">Closed</span>');
                }

                return `
                  <tr>
                    <td class="font-mono" style="font-weight:600;">${escapeHtml(res.reservationId)}</td>
                    <td>
                      <div style="font-weight:600;">${escapeHtml(cust.name)}</div>
                      <div class="font-mono" style="font-size:0.72rem;color:var(--text-secondary);">${escapeHtml(cust.phone)}</div>
                    </td>
                    <td>Room ${escapeHtml(res.roomNumber)} <span style="color:var(--text-secondary);font-size:0.75rem;">(${escapeHtml(room.category)})</span></td>
                    <td class="font-mono" style="font-size:0.76rem;">
                      <div>${escapeHtml(res.checkIn)} → ${escapeHtml(res.checkOut)}</div>
                      <div style="color:var(--text-secondary);">${res.nights} ${res.nights === 1 ? 'night' : 'nights'}</div>
                    </td>
                    <td class="font-mono">
                      <div style="font-weight:600;">${formatCurrency(res.totalPKR)}</div>
                      <div style="font-size:0.72rem;color:${res.status === 'Cancelled' ? 'var(--text-muted)' : balPKR > 0 ? '#8F6424' : 'var(--sage-primary)'};">
                        ${res.status === 'Cancelled' ? 'Cancelled' : balPKR > 0 ? `Due: ${formatCurrency(balPKR)}` : 'Paid'}
                      </div>
                    </td>
                    <td>${renderStatusBadge(res.status)}</td>
                    <td><div style="display:flex;gap:6px;flex-wrap:wrap;">${actions.join('')}</div></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `;
      }

      /* --- 7.6 PAYMENTS --- */
      function syncPaymentSelect(preselectId = null) {
        const selectEl = document.getElementById('payBookingSelect');
        const amountEl = document.getElementById('payAmountInput');
        document.getElementById('payAmountLabel').textContent = `Amount (${UIState.currency})`;

        const openRes = LuxoraDataService.getReservations().filter(
          r => r.status !== 'Cancelled' && LuxoraDataService.getBalancePKR(r) > 0
        );

        if (openRes.length === 0) {
          selectEl.innerHTML = '<option value="">All reservations are paid in full</option>';
          amountEl.value = '';
          return;
        }

        selectEl.innerHTML = openRes.map(r => {
          const cust = getCustomerById(r.customerId);
          const balPKR = LuxoraDataService.getBalancePKR(r);
          return `<option value="${escapeHtml(r.reservationId)}">${escapeHtml(r.reservationId)} — ${escapeHtml(cust.name)} (Due: ${formatCurrency(balPKR)})</option>`;
        }).join('');

        if (preselectId && openRes.some(r => r.reservationId === preselectId)) {
          selectEl.value = preselectId;
        }

        const chosen = openRes.find(r => r.reservationId === selectEl.value) || openRes[0];
        const dueConverted = fromPKR(LuxoraDataService.getBalancePKR(chosen), UIState.currency);
        amountEl.value = dueConverted.toFixed(2);
      }

      function renderPayments() {
        const payments = LuxoraDataService.getPayments();
        const receivedPKR = payments.reduce((s, p) => s + Number(p.amountPKR), 0);
        const pendingPKR = LuxoraDataService.getReservations()
          .filter(r => r.status !== 'Cancelled')
          .reduce((s, r) => s + LuxoraDataService.getBalancePKR(r), 0);

        document.getElementById('paymentsKpiRow').innerHTML = `
          <article class="card hoverable kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Payments Received</span>
              <span class="kpi-icon" aria-hidden="true">✓</span>
            </div>
            <div class="kpi-number">${formatCurrency(receivedPKR)}</div>
            <div class="kpi-meta">Total collected payments</div>
          </article>

          <article class="card hoverable kpi-card gold-accent">
            <div class="kpi-top">
              <span class="kpi-label">Pending Balance</span>
              <span class="kpi-icon" aria-hidden="true">◷</span>
            </div>
            <div class="kpi-number">${formatCurrency(pendingPKR)}</div>
            <div class="kpi-meta">Remaining across active stays</div>
          </article>

          <article class="card hoverable kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Receipts</span>
              <span class="kpi-icon" aria-hidden="true">#</span>
            </div>
            <div class="kpi-number">${payments.length}</div>
            <div class="kpi-meta">Recorded payment transactions</div>
          </article>
        `;

        const container = document.getElementById('paymentsTableContainer');
        if (payments.length === 0) {
          container.innerHTML = '<div class="empty-state">No payments recorded yet.</div>';
          return;
        }

        container.innerHTML = `
          <table>
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Reservation</th>
                <th>Customer</th>
                <th>Method</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Voucher</th>
              </tr>
            </thead>
            <tbody>
              ${payments.map(pay => {
                const res = LuxoraDataService.getReservations().find(r => r.reservationId === pay.reservationId);
                const cust = res ? getCustomerById(res.customerId) : { name: '—' };
                return `
                  <tr>
                    <td class="font-mono" style="font-weight:600;">${escapeHtml(pay.paymentId)}</td>
                    <td class="font-mono">${escapeHtml(pay.reservationId)}</td>
                    <td style="font-weight:600;">${escapeHtml(cust.name)}</td>
                    <td><span class="badge badge-slate">${escapeHtml(pay.method)}</span></td>
                    <td class="font-mono" style="font-size:0.76rem;">${escapeHtml(pay.date)}</td>
                    <td class="font-mono" style="font-weight:600;color:var(--sage-primary);">${formatCurrency(pay.amountPKR)}</td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm" data-open-receipt="${pay.paymentId}">Receipt</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `;
      }

      function openReceiptModal(paymentId) {
        const pay = LuxoraDataService.getPayments().find(p => p.paymentId === paymentId);
        if (!pay) return;

        const res = LuxoraDataService.getReservations().find(r => r.reservationId === pay.reservationId);
        const cust = res ? getCustomerById(res.customerId) : { name: 'Guest' };
        const room = res ? getRoomByNumber(res.roomNumber) : { roomNumber: '—', category: 'Room' };
        const balPKR = res ? LuxoraDataService.getBalancePKR(res) : 0;

        document.getElementById('receiptModalBody').innerHTML = `
          <div id="receiptPrintableBox" style="border:1px solid var(--border-hairline);border-radius:var(--radius-md);padding:20px;background:#FAFDFB;">
            <div style="text-align:center;padding-bottom:14px;border-bottom:1px dashed var(--border-strong);margin-bottom:14px;">
              <div class="font-serif" style="font-size:1.55rem;font-weight:700;letter-spacing:0.14em;">LUXORA</div>
              <div style="font-size:0.68rem;text-transform:uppercase;letter-spacing:0.12em;color:var(--gold-primary);font-weight:700;">Official Payment Receipt</div>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;font-size:0.82rem;">
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-secondary);">Receipt ID</span>
                <strong class="font-mono">${escapeHtml(pay.paymentId)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-secondary);">Date</span>
                <span class="font-mono">${escapeHtml(pay.date)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-secondary);">Customer</span>
                <strong>${escapeHtml(cust.name)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-secondary);">Reservation &amp; Room</span>
                <span class="font-mono">${escapeHtml(pay.reservationId)} · Room ${escapeHtml(room.roomNumber)} (${escapeHtml(room.category)})</span>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-secondary);">Method</span>
                <span>${escapeHtml(pay.method)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-secondary);">Status</span>
                <span>${escapeHtml(pay.status)}</span>
              </div>
              <div style="margin-top:8px;padding-top:10px;border-top:1px solid var(--border-hairline);display:flex;justify-content:space-between;align-items:baseline;">
                <span style="font-weight:700;">Amount Paid</span>
                <strong class="font-mono" style="font-size:1.12rem;color:var(--sage-primary);">${formatCurrency(pay.amountPKR)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--text-secondary);">
                <span>Remaining Balance</span>
                <span class="font-mono">${formatCurrency(balPKR)}</span>
              </div>
            </div>
          </div>
        `;

        document.getElementById('receiptVoucherModal').classList.add('open');
      }

      /* --- 7.7 WAITING LIST --- */
      function renderWaitingList() {
        const list = LuxoraDataService.getWaitingList();
        const container = document.getElementById('waitlistQueueContainer');
        const assignBtn = document.getElementById('btnAssignNextGuest');
        assignBtn.disabled = true;
        assignBtn.title = 'The backend advances the FIFO queue automatically during check-out.';
        assignBtn.textContent = 'Automatic at Check-Out';

        if (list.length === 0) {
          container.innerHTML = '<div class="empty-state">No guests are currently in the waiting list.</div>';
          return;
        }

        container.innerHTML = list.map((item, idx) => {
          const isHead = idx === 0;

          return `
            <div class="queue-row ${isHead ? 'first-in-line' : ''}">
              <div style="display:flex;align-items:center;gap:14px;">
                <div class="queue-badge-num">#${idx + 1}</div>
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong style="font-size:0.93rem;">${escapeHtml(item.guestName)}</strong>
                    ${isHead ? '<span class="badge badge-sage">#1 Next in Line</span>' : `<span class="badge badge-slate">Position #${idx + 1}</span>`}
                  </div>
                  <div class="font-mono" style="font-size:0.75rem;color:var(--text-secondary);margin-top:3px;">
                    Waiting-list entry ${item.entryId}
                  </div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:0.75rem;font-weight:600;color:var(--text-secondary);">FIFO queue</span>
                <button type="button" class="btn btn-amber btn-sm" data-remove-waitlist="${item.entryId}" disabled title="Manual removal is not supported by the backend API.">Remove</button>
              </div>
            </div>
          `;
        }).join('');
      }

      /* ----------------------------------------------------------------------
         8. QUICK ROOM FINDER DRAWER (BOTTOM-RIGHT LAUNCHER)
         ---------------------------------------------------------------------- */
      function openQuickFinderDrawer() {
        document.getElementById('qdBudgetLabel').textContent = `Max Budget Per Night (${UIState.currency})`;
        const converted = fromPKR(150000, UIState.currency);
        document.getElementById('qdBudget').value =
          UIState.currency === 'PKR' ? Math.round(converted) : converted.toFixed(0);
        document.getElementById('quickFinderBackdrop').classList.add('open');
        runQuickDrawerSearch();
      }

      function closeQuickFinderDrawer() {
        document.getElementById('quickFinderBackdrop').classList.remove('open');
      }

      async function runQuickDrawerSearch() {
        const checkIn = document.getElementById('qdCheckIn').value;
        const checkOut = document.getElementById('qdCheckOut').value;
        const guests = Number(document.getElementById('qdGuests').value);
        const budgetEntered = Number(document.getElementById('qdBudget').value) || 0;
        const maxBudgetPKR = toPKR(budgetEntered, UIState.currency);

        const res = await LuxoraDataService.searchOptimalRooms({
          checkIn,
          checkOut,
          guests,
          category: 'Any',
          maxBudgetPKR,
          priority: 'lowest-cost'
        });

        const target = document.getElementById('quickDrawerResults');
        if (!res.ok) {
          target.innerHTML = `<div class="empty-state">${escapeHtml(res.message)}</div>`;
          return;
        }

        const matches = res.data.matches;
        if (matches.length === 0) {
          target.innerHTML = `<div class="empty-state">No available rooms found within ${formatCurrency(maxBudgetPKR)} per night.</div>`;
          return;
        }

        target.innerHTML = `
          <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;color:var(--text-secondary);margin-bottom:8px;">
            Recommended Rooms (${matches.length})
          </div>
          ${matches.map((rm, idx) => `
            <div style="border:1px solid ${idx === 0 ? 'var(--gold-primary)' : 'var(--border-hairline)'};background:${idx === 0 ? 'var(--champagne-ivory)' : '#FFFFFF'};border-radius:var(--radius-md);padding:13px 15px;margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <div>
                  <div style="display:flex;align-items:center;gap:6px;">
                    ${idx === 0 ? '<span class="badge badge-gold">★ Best Match</span>' : ''}
                    <strong class="font-mono">Room ${rm.roomNumber}</strong>
                    <span style="font-size:0.75rem;color:var(--text-secondary);">(${escapeHtml(rm.category)})</span>
                  </div>
                  <div class="font-mono" style="font-size:0.76rem;color:var(--text-secondary);margin-top:3px;">
                    ${formatCurrency(rm.ratePKR)}/night · ${rm.nights} nights
                  </div>
                </div>
                <div style="text-align:right;">
                  <div class="font-mono" style="font-weight:700;font-size:0.95rem;">${formatCurrency(rm.totalStayPKR)}</div>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    style="margin-top:6px;"
                    data-quick-drawer-book="${rm.roomNumber}"
                    data-qd-in="${checkIn}"
                    data-qd-out="${checkOut}">
                    Book Room
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        `;
      }

      /* ----------------------------------------------------------------------
         9. NAVIGATION, OPENING REVEAL & RENDER ORCHESTRATION
         ---------------------------------------------------------------------- */
      function playOpeningCinemaReveal() {
        const overlay = document.getElementById('luxoraIntroOverlay');
        const beam = document.getElementById('introBeamFill');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        overlay.classList.remove('lifted');
        beam.style.animation = 'none';
        void beam.offsetWidth;
        beam.style.animation = '';

        setTimeout(() => {
          overlay.classList.add('lifted');
        }, reduced ? 80 : 900);
      }

      function renderAllSections() {
        renderDashboard();
        renderCustomers();
        renderRooms();
        syncAiBudgetControls(false);
        renderAiResultsStage();
        syncReservationFormDropdowns();
        renderReservations();
        syncPaymentSelect();
        renderPayments();
        renderWaitingList();
        refreshScrollRevealElements();
      }

      function setConnectionStatus(online) {
        const statusText = document.getElementById('connectionStatusText');
        const statusPill = document.getElementById('connectionStatusPill');
        const statusDot = document.getElementById('connectionStatusDot');
        const pulse = document.getElementById('connectionStatusPulse');
        const label = online ? 'Backend Online' : 'Backend Offline';
        const color = online ? 'var(--sage-primary)' : 'var(--amber-text)';

        statusText.textContent = label;
        statusPill.title = online ? 'Connected to the hotel backend' : 'Backend is unavailable';
        statusDot.style.backgroundColor = color;
        pulse.style.backgroundColor = color;
      }

      function navigateToSection(sectionId, focusElementId = null) {
        if (!PAGE_META[sectionId]) return;

        if (sectionId !== 'room-finder') {
          document.body.classList.remove('standalone-mode');
        }

        const isSame = UIState.activeSection === sectionId;
        UIState.activeSection = sectionId;

        document.querySelectorAll('.nav-btn').forEach(btn => {
          const active = btn.getAttribute('data-section') === sectionId;
          btn.classList.toggle('active', active);
          if (active) btn.setAttribute('aria-current', 'page');
          else btn.removeAttribute('aria-current');
        });

        document.getElementById('pageTitle').textContent = PAGE_META[sectionId].title;
        document.getElementById('pageSubtitle').textContent = PAGE_META[sectionId].subtitle;
        closeMobileDrawer();

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (isSame || reduced) {
          document.querySelectorAll('.module-view').forEach(v => {
            v.classList.toggle('active', v.id === 'view-' + sectionId);
          });
          refreshScrollRevealElements();
          if (focusElementId) {
            setTimeout(() => {
              const el = document.getElementById(focusElementId);
              if (el) el.focus();
            }, 40);
          }
          return;
        }

        const sweep = document.getElementById('topSweepBar');
        const skeleton = document.getElementById('moduleSkeletonOverlay');

        sweep.classList.remove('sweeping');
        void sweep.offsetWidth;
        sweep.classList.add('sweeping');

        document.querySelectorAll('.module-view').forEach(v => v.classList.remove('active'));
        skeleton.classList.add('active');

        setTimeout(() => {
          skeleton.classList.remove('active');
          const targetView = document.getElementById('view-' + sectionId);
          if (targetView) targetView.classList.add('active');
          refreshScrollRevealElements();

          if (focusElementId) {
            const el = document.getElementById(focusElementId);
            if (el) el.focus();
          }
        }, 210);
      }

      function closeMobileDrawer() {
        document.getElementById('sidebar').classList.remove('mobile-open');
        document.getElementById('mobileDrawerBackdrop').classList.remove('open');
        document.getElementById('btnMobileMenu').setAttribute('aria-expanded', 'false');
      }

      /* ----------------------------------------------------------------------
         10. EVENT BINDINGS & INITIALIZATION
         ---------------------------------------------------------------------- */
      function initDefaultDates() {
        const tomorrow = isoOffsetDate(1);
        const fourDays = isoOffsetDate(4);

        document.getElementById('aiCheckInInput').value = tomorrow;
        document.getElementById('aiCheckOutInput').value = fourDays;
        document.getElementById('bookingCheckInInput').value = tomorrow;
        document.getElementById('bookingCheckOutInput').value = fourDays;
        document.getElementById('wlDateInput').value = tomorrow;
        document.getElementById('qdCheckIn').value = tomorrow;
        document.getElementById('qdCheckOut').value = fourDays;
      }

      function syncNewRoomCapacity() {
        const capacityByCategory = { Single: 1, Double: 2, Deluxe: 2 };
        const category = document.getElementById('newRoomCatSelect').value;
        document.getElementById('newRoomCapSelect').value =
          String(capacityByCategory[category] || 1);
      }

      function bindAllEvents() {
        // Sidebar Navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
          btn.addEventListener('click', () => navigateToSection(btn.getAttribute('data-section')));
        });

        // Replay Intro
        document.getElementById('btnReplayIntro').addEventListener('click', playOpeningCinemaReveal);

        // Standalone Presentation Mode
        document.getElementById('btnEnterStandalone').addEventListener('click', () => {
          document.body.classList.add('standalone-mode');
          showToast('AI Room Finder opened in Standalone Presentation Mode.');
        });

        document.getElementById('btnExitStandalone').addEventListener('click', () => {
          document.body.classList.remove('standalone-mode');
        });

        // Floating Bottom-Right AI Room Finder Launcher & Drawer
        document.getElementById('floatingAiLauncher').addEventListener('click', openQuickFinderDrawer);
        document.getElementById('btnCloseQuickDrawer').addEventListener('click', closeQuickFinderDrawer);
        document.getElementById('btnCloseQuickDrawerFooter').addEventListener('click', closeQuickFinderDrawer);
        document.getElementById('quickFinderBackdrop').addEventListener('click', e => {
          if (e.target === e.currentTarget) closeQuickFinderDrawer();
        });

        document.getElementById('btnOpenFullAiStudio').addEventListener('click', () => {
          closeQuickFinderDrawer();
          navigateToSection('room-finder');
        });

        document.getElementById('formQuickDrawerSearch').addEventListener('submit', async e => {
          e.preventDefault();
          await runQuickDrawerSearch();
        });

        // Live PKR / USD / AED Currency Switcher
        document.querySelectorAll('.currency-opt').forEach(btn => {
          btn.addEventListener('click', () => {
            const nextCode = btn.getAttribute('data-currency');
            if (nextCode === UIState.currency) return;

            const currentBudgetPKR = toPKR(
              Number(document.getElementById('aiBudgetNumeric').value) || 160000,
              UIState.currency
            );

            UIState.currency = nextCode;

            document.querySelectorAll('.currency-opt').forEach(opt => {
              const active = opt.getAttribute('data-currency') === nextCode;
              opt.classList.toggle('active', active);
              opt.setAttribute('aria-pressed', String(active));
            });

            const convertedBudget = fromPKR(currentBudgetPKR, nextCode);
            document.getElementById('aiBudgetNumeric').value =
              nextCode === 'PKR' ? Math.round(convertedBudget) : convertedBudget.toFixed(0);

            renderAllSections();
            showToast(`Currency switched to ${nextCode}.`);
          });
        });

        // Mobile Drawer
        const btnMobile = document.getElementById('btnMobileMenu');
        const sidebar = document.getElementById('sidebar');
        const backdrop = document.getElementById('mobileDrawerBackdrop');

        btnMobile.addEventListener('click', () => {
          const open = sidebar.classList.toggle('mobile-open');
          backdrop.classList.toggle('open', open);
          btnMobile.setAttribute('aria-expanded', String(open));
        });
        backdrop.addEventListener('click', closeMobileDrawer);

        // Open Modals Buttons
        document.getElementById('btnOpenAddCustomerModal').addEventListener('click', () => {
          document.getElementById('formAddCustomer').reset();
          document.getElementById('addCustomerModal').classList.add('open');
          document.getElementById('custNameInput').focus();
        });

        document.getElementById('btnQuickOpenAddCustomer').addEventListener('click', () => {
          navigateToSection('customers');
          setTimeout(() => {
            document.getElementById('formAddCustomer').reset();
            document.getElementById('addCustomerModal').classList.add('open');
            document.getElementById('custNameInput').focus();
          }, 230);
        });

        document.getElementById('btnOpenAddRoomModal').addEventListener('click', () => {
          document.getElementById('formAddRoom').reset();
          document.getElementById('addRoomModalSub').textContent = `Register a new room in ${UIState.currency}`;
          document.getElementById('newRoomRateLabel').textContent = `Rate per Night (${UIState.currency})`;
          syncNewRoomCapacity();
          document.getElementById('addRoomModal').classList.add('open');
          document.getElementById('newRoomNumInput').focus();
        });

        // Delegated Click Events
        document.addEventListener('click', async e => {
          const navTarget = e.target.closest('[data-nav-target]');
          if (navTarget) {
            e.preventDefault();
            navigateToSection(
              navTarget.getAttribute('data-nav-target'),
              navTarget.getAttribute('data-focus-id')
            );
            return;
          }

          const viewCustBtn = e.target.closest('[data-view-customer]');
          if (viewCustBtn) {
            openViewCustomerModal(viewCustBtn.getAttribute('data-view-customer'));
            return;
          }

          const editCustBtn = e.target.closest('[data-edit-customer]');
          if (editCustBtn) {
            openEditCustomerModal(editCustBtn.getAttribute('data-edit-customer'));
            return;
          }

          const delCustBtn = e.target.closest('[data-delete-customer]');
          if (delCustBtn) {
            openConfirmDeleteModal(delCustBtn.getAttribute('data-delete-customer'));
            return;
          }

          const editRoomBtn = e.target.closest('[data-edit-room]');
          if (editRoomBtn) {
            openEditRoomModal(editRoomBtn.getAttribute('data-edit-room'));
            return;
          }

          const bookRoomBtn = e.target.closest('[data-book-room-num]');
          if (bookRoomBtn) {
            const rm = bookRoomBtn.getAttribute('data-book-room-num');
            navigateToSection('reservations');
            syncReservationFormDropdowns(rm, null);
            showToast(`Room ${rm} selected for booking.`);
            return;
          }

          const aiBookBtn = e.target.closest('[data-ai-book-room]');
          if (aiBookBtn) {
            openAiBookRoomModal(
              aiBookBtn.getAttribute('data-ai-book-room'),
              aiBookBtn.getAttribute('data-ai-checkin'),
              aiBookBtn.getAttribute('data-ai-checkout')
            );
            return;
          }

          const quickDrawerBookBtn = e.target.closest('[data-quick-drawer-book]');
          if (quickDrawerBookBtn) {
            closeQuickFinderDrawer();
            openAiBookRoomModal(
              quickDrawerBookBtn.getAttribute('data-quick-drawer-book'),
              quickDrawerBookBtn.getAttribute('data-qd-in'),
              quickDrawerBookBtn.getAttribute('data-qd-out')
            );
            return;
          }

          const statusResBtn = e.target.closest('[data-next-res-status]');
          if (statusResBtn) {
            const id = statusResBtn.getAttribute('data-status-res-id');
            const nextStat = statusResBtn.getAttribute('data-next-res-status');
            const res = await LuxoraDataService.updateReservationStatus(id, nextStat);
            if (res.ok) {
              renderAllSections();
              showToast(`Reservation ${id} updated to ${nextStat}.`);
            } else {
              showToast(res.message, 'amber');
            }
            return;
          }

          const receiptBtn = e.target.closest('[data-open-receipt]');
          if (receiptBtn) {
            openReceiptModal(receiptBtn.getAttribute('data-open-receipt'));
            return;
          }

          const removeWlBtn = e.target.closest('[data-remove-waitlist]');
          if (removeWlBtn) {
            const id = removeWlBtn.getAttribute('data-remove-waitlist');
            const res = await LuxoraDataService.dequeueWaitingList(id);
            if (res.ok) {
              renderWaitingList();
              showToast(`Removed ${res.data.guestName} from waiting list.`);
            } else {
              showToast(res.message, 'amber');
            }
            return;
          }

          const closeModalBtn = e.target.closest('[data-close-modal]');
          if (closeModalBtn) {
            document.getElementById(closeModalBtn.getAttribute('data-close-modal')).classList.remove('open');
          }
        });

        // Close Modals on Backdrop or Escape Key
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
          overlay.addEventListener('click', e => {
            if (e.target === overlay) overlay.classList.remove('open');
          });
        });

        document.addEventListener('keydown', e => {
          if (e.key === 'Escape') {
            document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
            closeQuickFinderDrawer();
            closeMobileDrawer();
          }
        });

        // Submit Add Customer
        document.getElementById('btnSubmitAddCustomer').addEventListener('click', async () => {
          const name = document.getElementById('custNameInput').value;
          const email = document.getElementById('custEmailInput').value;
          const phone = document.getElementById('custPhoneInput').value;
          const idDoc = document.getElementById('custIdDocInput').value;

          if (!name.trim() || !email.trim() || !phone.trim() || !idDoc.trim()) {
            showToast('Please fill in all customer fields.', 'amber');
            return;
          }

          const res = await LuxoraDataService.addCustomer({ name, email, phone, idDoc });
          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          document.getElementById('addCustomerModal').classList.remove('open');
          renderAllSections();
          showToast(`Added ${res.data.name} (${res.data.customerId}).`);
        });

        // Confirm Delete Customer
        document.getElementById('btnConfirmDeleteCustomer').addEventListener('click', async () => {
          if (!UIState.pendingDeleteCustomerId) return;
          const res = await LuxoraDataService.deleteCustomer(UIState.pendingDeleteCustomerId);

          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          document.getElementById('confirmDeleteModal').classList.remove('open');
          UIState.pendingDeleteCustomerId = null;
          renderAllSections();
          showToast(`Deleted customer ${res.data.name}.`);
        });

        document.getElementById('viewCustomerModalBody').addEventListener('submit', async e => {
          if (e.target.id !== 'editCustomerForm') return;
          e.preventDefault();
          const customerId = UIState.activeCustomerId;
          const name = document.getElementById('editCustNameInput').value;
          const email = document.getElementById('editCustEmailInput').value;
          const phone = document.getElementById('editCustPhoneInput').value;
          const idDoc = document.getElementById('editCustIdDocInput').value;
          if (!name.trim() || !email.trim() || !phone.trim() || !idDoc.trim()) {
            showToast('Please fill in all customer fields.', 'amber');
            return;
          }
          const result = await LuxoraDataService.updateCustomer(customerId, {
            name, email, phone, idDoc
          });
          if (!result.ok) {
            showToast(result.message, 'amber');
            return;
          }
          renderAllSections();
          openViewCustomerModal(result.data.customerId);
          showToast(`Updated ${result.data.name}.`);
        });

        // Book from View Customer Modal
        document.getElementById('btnBookFromCustomerModal').addEventListener('click', () => {
          const custId = UIState.activeCustomerId;
          document.getElementById('viewCustomerModal').classList.remove('open');
          navigateToSection('reservations');
          if (custId) syncReservationFormDropdowns(null, custId);
        });

        // Customer Search Input
        document.getElementById('customerSearchInput').addEventListener('input', e => {
          UIState.customerSearch = e.target.value;
          renderCustomers();
          refreshScrollRevealElements();
        });

        // Submit Add Room
        document.getElementById('btnSubmitAddRoom').addEventListener('click', async () => {
          const roomNumber = document.getElementById('newRoomNumInput').value;
          const category = document.getElementById('newRoomCatSelect').value;
          const rateEntered = Number(document.getElementById('newRoomRateInput').value);
          const status = 'Available';

          if (!/^[1-9]\d*$/.test(roomNumber.trim()) || isNaN(rateEntered) || rateEntered <= 0) {
            showToast('Enter a valid room number and nightly rate.', 'amber');
            return;
          }

          const ratePKR = toPKR(rateEntered, UIState.currency);
          const res = await LuxoraDataService.addRoom({ roomNumber, category, ratePKR, status });
          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          document.getElementById('addRoomModal').classList.remove('open');
          renderAllSections();
          showToast(`Room ${res.data.roomNumber} (${res.data.category}) added.`);
        });

        // Submit Edit Room Rate / Status
        document.getElementById('btnSubmitEditRoom').addEventListener('click', async () => {
          if (!UIState.editingRoomNumber) return;
          const rateEntered = Number(document.getElementById('editRoomRateInput').value);
          const status = document.getElementById('editRoomStatusSelect').value;

          if (isNaN(rateEntered) || rateEntered <= 0) {
            showToast('Enter a valid positive rate.', 'amber');
            return;
          }

          const ratePKR = toPKR(rateEntered, UIState.currency);
          const res = await LuxoraDataService.updateRoom(UIState.editingRoomNumber, { ratePKR, status });
          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          document.getElementById('editRoomModal').classList.remove('open');
          renderAllSections();
          showToast(`Room ${UIState.editingRoomNumber} updated.`);
        });

        document.getElementById('newRoomCatSelect').addEventListener('change', syncNewRoomCapacity);

        // Room Filter Tabs
        document.getElementById('roomStatusTabs').addEventListener('click', e => {
          const pill = e.target.closest('[data-room-stat]');
          if (!pill) return;
          UIState.roomStatusFilter = pill.getAttribute('data-room-stat');
          document.querySelectorAll('#roomStatusTabs .tab-pill').forEach(p => p.classList.toggle('active', p === pill));
          renderRooms();
          refreshScrollRevealElements();
        });

        // AI Room Finder Budget Sync & Animated 4-Step Search
        document.getElementById('aiBudgetNumeric').addEventListener('input', () => syncAiBudgetControls(false));
        document.getElementById('aiBudgetSlider').addEventListener('input', () => syncAiBudgetControls(true));

        document.getElementById('formAiRoomFinder').addEventListener('submit', async e => {
          e.preventDefault();
          const checkIn = document.getElementById('aiCheckInInput').value;
          const checkOut = document.getElementById('aiCheckOutInput').value;
          const guests = Number(document.getElementById('aiGuestsSelect').value);
          const category = document.getElementById('aiCategorySelect').value;
          const budgetEntered = Number(document.getElementById('aiBudgetNumeric').value) || 0;
          const maxBudgetPKR = toPKR(budgetEntered, UIState.currency);

          if (LuxoraDataService.computeNights(checkIn, checkOut) <= 0) {
            showToast('Check-out date must be after check-in date.', 'amber');
            return;
          }

          const runBtn = document.getElementById('btnRunAiSearch');
          const stage = document.getElementById('aiResultsStage');
          runBtn.disabled = true;

          const steps = [
            'Checking room availability across selected dates',
            'Verifying guest capacity and category preferences',
            'Comparing total stay cost against budget',
            'Running Uniform Cost Search'
          ];

          stage.innerHTML = `
            <div class="eval-progress-card">
              <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:var(--gold-primary);">
                ✦ Evaluating Rooms
              </div>
              <div class="font-serif" style="font-size:1.35rem;font-weight:700;margin-top:2px;margin-bottom:12px;">
                Finding Your Best Room Matches...
              </div>
              ${steps.map((label, idx) => `
                <div id="aiEvalRow-${idx}" class="eval-step-row ${idx === 0 ? 'active' : ''}">
                  <span class="eval-bullet">${idx === 0 ? '' : idx + 1}</span>
                  <span>${label}</span>
                </div>
              `).join('')}
            </div>
          `;

          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          const interval = reduced ? 20 : 165;

          steps.forEach((_, idx) => {
            if (idx === 0) return;
            setTimeout(() => {
              const prev = document.getElementById(`aiEvalRow-${idx - 1}`);
              if (prev) {
                prev.classList.remove('active');
                prev.classList.add('done');
                prev.querySelector('.eval-bullet').textContent = '✓';
              }
              const curr = document.getElementById(`aiEvalRow-${idx}`);
              if (curr) {
                curr.classList.add('active');
                curr.querySelector('.eval-bullet').textContent = '';
              }
            }, idx * interval);
          });

          setTimeout(async () => {
            const response = await LuxoraDataService.searchOptimalRooms({
              checkIn,
              checkOut,
              guests,
              category,
              maxBudgetPKR
            });
            runBtn.disabled = false;
            if (!response.ok) {
              showToast(response.message, 'amber');
              return;
            }
            UIState.aiLastReport = response.data;
            renderAiResultsStage();
          }, steps.length * interval + (reduced ? 20 : 110));
        });

        // Confirm Booking from AI Room Finder Modal
        document.getElementById('btnConfirmAiRoomBooking').addEventListener('click', async () => {
          if (!UIState.pendingAiRoomBooking) return;
          const customerId = document.getElementById('aiBookCustomerSelect').value;
          const { roomNumber, checkIn, checkOut } = UIState.pendingAiRoomBooking;

          const res = await LuxoraDataService.createReservation({
            customerId,
            roomNumber,
            checkIn,
            checkOut
          });

          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          document.getElementById('aiBookRoomModal').classList.remove('open');
          document.body.classList.remove('standalone-mode');

          if (UIState.aiLastReport) {
            const refreshed = await LuxoraDataService.searchOptimalRooms(UIState.aiLastReport);
            if (refreshed.ok) UIState.aiLastReport = refreshed.data;
          }

          renderAllSections();
          navigateToSection('reservations');
          showToast(`Room ${roomNumber} booked (${res.data.reservationId}).`);
        });

        // Reservations Form, Search & Status Tabs
        ['bookingRoomSelect', 'bookingCheckInInput', 'bookingCheckOutInput'].forEach(id => {
          document.getElementById(id).addEventListener('change', updateReservationCostCalculator);
        });

        document.getElementById('formCreateReservation').addEventListener('submit', async e => {
          e.preventDefault();
          const customerId = document.getElementById('bookingGuestSelect').value;
          const roomNumber = document.getElementById('bookingRoomSelect').value;
          const checkIn = document.getElementById('bookingCheckInInput').value;
          const checkOut = document.getElementById('bookingCheckOutInput').value;

          const res = await LuxoraDataService.createReservation({ customerId, roomNumber, checkIn, checkOut });
          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }
          renderAllSections();
          showToast(`Reservation ${res.data.reservationId} confirmed for Room ${res.data.roomNumber}.`);
        });

        document.getElementById('reservationSearchInput').addEventListener('input', e => {
          UIState.reservationSearch = e.target.value;
          renderReservations();
        });

        document.getElementById('bookingStatusTabs').addEventListener('click', e => {
          const pill = e.target.closest('[data-book-stat]');
          if (!pill) return;
          UIState.bookingStatusFilter = pill.getAttribute('data-book-stat');
          document.querySelectorAll('#bookingStatusTabs .tab-pill').forEach(p => p.classList.toggle('active', p === pill));
          renderReservations();
        });

        // Payments Form & Copy Receipt
        document.getElementById('payBookingSelect').addEventListener('change', e => {
          const res = LuxoraDataService.getReservations().find(r => r.reservationId === e.target.value);
          if (res) {
            const dueConverted = fromPKR(LuxoraDataService.getBalancePKR(res), UIState.currency);
            document.getElementById('payAmountInput').value = dueConverted.toFixed(2);
          }
        });

        document.getElementById('formRecordPayment').addEventListener('submit', async e => {
          e.preventDefault();
          const reservationId = document.getElementById('payBookingSelect').value;
          const amountEntered = Number(document.getElementById('payAmountInput').value);
          const method = document.getElementById('payMethodSelect').value;
          const amountPKR = toPKR(amountEntered, UIState.currency);
          const res = await LuxoraDataService.recordPayment({
            reservationId, amountPKR, method, currency: UIState.currency
          });
          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          document.getElementById('payNoteInput').value = '';
          renderAllSections();
          showToast(`Payment ${res.data.paymentId} (${formatCurrency(res.data.amountPKR)}) recorded.`);
        });

        document.getElementById('btnCopyReceipt').addEventListener('click', () => {
          const box = document.getElementById('receiptPrintableBox');
          if (!box) return;
          const area = document.createElement('textarea');
          area.value = box.innerText.replace(/\n{2,}/g, '\n').trim();
          document.body.appendChild(area);
          area.select();
          try {
            document.execCommand('copy');
            showToast('Receipt copied to clipboard.');
          } catch (err) {
            showToast('Receipt ready.', 'amber');
          }
          document.body.removeChild(area);
        });

        // Waiting List Form & Assign Next Guest
        document.getElementById('formEnqueueWaitlist').addEventListener('submit', async e => {
          e.preventDefault();
          const guestName = document.getElementById('wlNameInput').value;
          if (!guestName.trim()) {
            showToast('Enter a guest name.', 'amber');
            return;
          }

          const res = await LuxoraDataService.enqueueWaitingList({ guestName });
          if (res.ok) {
            document.getElementById('wlNameInput').value = '';
            renderWaitingList();
            showToast(`${res.data.guestName} added to waiting list at #${LuxoraDataService.getWaitingList().length}.`);
          } else {
            showToast(res.message, 'amber');
          }
        });

        document.getElementById('btnAssignNextGuest').addEventListener('click', async () => {
          const res = await LuxoraDataService.dequeueWaitingList();
          if (!res.ok) {
            showToast(res.message, 'amber');
            return;
          }

          const { waitlistEntry, matchedRoom, reservation } = res.data;
          renderAllSections();
          navigateToSection('reservations');
          showToast(
            `Assigned ${waitlistEntry.guestName} (#1) to Room ${matchedRoom.roomNumber} (${reservation.reservationId}).`
          );
        });
      }

      document.addEventListener('DOMContentLoaded', async () => {
        initDefaultDates();
        bindAllEvents();
        initScrollRevealObserver();
        playOpeningCinemaReveal();
        const skeleton = document.getElementById('moduleSkeletonOverlay');
        skeleton.classList.add('active');
        window.addEventListener('luxora:connection', event => {
          setConnectionStatus(Boolean(event.detail && event.detail.online));
        });
        window.setInterval(() => {
          if (!document.hidden) LuxoraDataService.checkHealth();
        }, 15000);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) LuxoraDataService.checkHealth();
        });
        try {
          await LuxoraDataService.load();
          renderAllSections();
          skeleton.classList.remove('active');
        } catch (error) {
          skeleton.classList.remove('active');
          const online = document.getElementById('connectionStatusText').textContent === 'Backend Online';
          showToast(
            online
              ? `Backend is reachable, but application data could not be loaded: ${error.message}`
              : `Backend connection failed: ${error.message}`,
            'amber'
          );
        }
      });
    })();
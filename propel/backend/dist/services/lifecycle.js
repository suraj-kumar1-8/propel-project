"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ticketManager = exports.TicketLifecycleManager = void 0;
class TicketLifecycleManager {
    tickets = new Map();
    addTickets(newTickets) {
        const created = [];
        for (const t of newTickets) {
            // Check if ticket for this asset already exists and is active
            const existing = Array.from(this.tickets.values()).find(x => x.target_asset_id === t.target_asset_id && x.status !== 'CLOSED');
            if (!existing) {
                this.tickets.set(t.id, t);
                created.push(t);
            }
        }
        return created;
    }
    getTickets() {
        return Array.from(this.tickets.values()).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    getTicket(id) {
        return this.tickets.get(id);
    }
    updateStatus(ticketId, targetStatus, topology, engine, assignedCrew) {
        const ticket = this.tickets.get(ticketId);
        if (!ticket) {
            return { success: false, error: 'Ticket not found' };
        }
        // ENFORCE TELEMETRY RESTORATION VERIFICATION BEFORE CLOSING OR RESOLVING
        if (targetStatus === 'RESOLVED' || targetStatus === 'CLOSED') {
            const verification = this.verifyTelemetryRestoration(ticket, topology, engine);
            if (!verification.isRestored) {
                ticket.rejection_reason = verification.reason;
                this.tickets.set(ticketId, ticket);
                return {
                    success: false,
                    ticket,
                    error: `Refused: Telemetry verification failed. ${verification.reason}`
                };
            }
        }
        // State Machine Transitions
        ticket.status = targetStatus;
        ticket.updated_at = new Date().toISOString();
        if (assignedCrew) {
            ticket.assigned_crew = assignedCrew;
        }
        // If verified, auto-transition to CLOSED if target was VERIFIED
        if (targetStatus === 'VERIFIED') {
            ticket.status = 'CLOSED';
        }
        ticket.rejection_reason = undefined;
        this.tickets.set(ticketId, ticket);
        return { success: true, ticket };
    }
    // Auto-verify all active tickets against current telemetry
    autoVerifyRestorations(topology, engine) {
        const autoVerified = [];
        for (const ticket of this.tickets.values()) {
            if (ticket.status === 'CLOSED' || ticket.status === 'VERIFIED')
                continue;
            const verification = this.verifyTelemetryRestoration(ticket, topology, engine);
            if (verification.isRestored) {
                ticket.status = 'VERIFIED';
                ticket.updated_at = new Date().toISOString();
                ticket.rejection_reason = undefined;
                this.tickets.set(ticket.id, ticket);
                autoVerified.push(ticket);
                // Auto close after verification
                setTimeout(() => {
                    ticket.status = 'CLOSED';
                    ticket.updated_at = new Date().toISOString();
                    this.tickets.set(ticket.id, ticket);
                }, 1000);
            }
        }
        return autoVerified;
    }
    verifyTelemetryRestoration(ticket, topology, engine) {
        let poleIdsToCheck = [];
        if (ticket.type === 'FEEDER_FAULT') {
            const dtIds = topology.getFeederDTs(ticket.feeder_id);
            for (const dtId of dtIds) {
                poleIdsToCheck.push(...topology.getDTPoles(dtId));
            }
        }
        else if (ticket.type === 'DT_FAULT') {
            poleIdsToCheck = topology.getDTPoles(ticket.dt_id);
        }
        else if (ticket.type === 'SPAN_FAULT') {
            // Extract starting dark pole from target_asset_id e.g. "Span P-010 ➔ P-011"
            const match = ticket.target_asset_id.match(/➔\s*(P-[\w-]+)/);
            if (match && match[1]) {
                const rootDarkPole = match[1];
                poleIdsToCheck = topology.getDownstreamPoles(rootDarkPole);
            }
            else {
                poleIdsToCheck = topology.getDTPoles(ticket.dt_id);
            }
        }
        if (poleIdsToCheck.length === 0) {
            return { isRestored: true };
        }
        const darkPoles = [];
        for (const pId of poleIdsToCheck) {
            const state = engine.getPoleState(pId);
            if (!state || !state.energized) {
                darkPoles.push(pId);
            }
        }
        if (darkPoles.length > 0) {
            return {
                isRestored: false,
                reason: `${darkPoles.length}/${poleIdsToCheck.length} affected poles under ${ticket.target_asset_id} are still reporting DARK telemetry (${darkPoles.slice(0, 3).join(', ')}${darkPoles.length > 3 ? '...' : ''}).`
            };
        }
        return { isRestored: true };
    }
}
exports.TicketLifecycleManager = TicketLifecycleManager;
exports.ticketManager = new TicketLifecycleManager();

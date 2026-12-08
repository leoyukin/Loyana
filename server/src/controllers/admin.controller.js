import * as adminService from '../services/admin.service.js';
import { getLoginAttempts } from '../services/auth.service.js';
export async function getOverview(req, res) {
    try {
        const data = await adminService.getAdminOverview();
        return res.status(200).json(data);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function listInvites(req, res) {
    try {
        const invites = await adminService.listInviteCodes();
        return res.status(200).json({ invites });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function createInvite(req, res) {
    try {
        const invite = await adminService.createInviteCode(req.user.id, req.body);
        return res.status(201).json({ invite });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function revokeInvite(req, res) {
    try {
        const result = await adminService.revokeInviteCode(Number(req.params.id));
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}

export async function deleteInvites(req, res) {
    try {
        const result = await adminService.deleteInviteCode(Number(req.params.id));
        return res.status(200).json(result)
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}
export async function listUsers(req, res) {
    try {
        const users = await adminService.listAllUsers();
        return res.status(200).json({ users });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function changeUserRole(req, res) {
    try {
        const user = await adminService.updateUserRole(
            req.user.id,
            Number(req.params.id),
            req.body.role
        );
        return res.status(200).json({ user });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function listLoginAttempts(req, res) {
    try {
        const attempts = await getLoginAttempts();
        return res.status(200).json({ attempts });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function clearLoginAttempts(req, res) {
    try {
        const result = await adminService.clearSecurityLogs();
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function listDeletedRooms(req, res) {
    try {
        const rooms = await adminService.listDeletedRooms();
        return res.status(200).json({ rooms });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function restoreRoom(req, res) {
    try {
        const result = await adminService.restoreDeletedRoom(Number(req.params.id));
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function purgeRoom(req, res) {
    try {
        const result = await adminService.purgeDeletedRoomNow(Number(req.params.id));
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}
export async function forceStopNeko(req, res) {
    try {
        const result = await adminService.forceStopNeko();
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}

export async function issuePasswordResetCode(req, res) {
    try {
        const result = await adminService.createPasswordResetCode(req.user.id, Number(req.params.id));
        return res.status(201).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}


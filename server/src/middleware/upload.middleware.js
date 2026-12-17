import multer from "multer";
import path from 'path';
import fs from 'fs';


const uploadDir = path.resolve('uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const musicDir = path.resolve('uploads', 'music');
if (!fs.existsSync(musicDir)) {
    fs.mkdirSync(musicDir, { recursive: true });
}



const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const isRoomMedia = req.baseUrl === '/api/rooms' && (file.fieldname === 'avatar' || file.fieldname === 'banner');
        const prefix = isRoomMedia ? `room-${file.fieldname}` : file.fieldname;
        cb(null, `${prefix}-${req.user.id}-${Date.now()}${ext}`);
    },
});

const audioStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, musicDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `audio-${req.user.id}-${Date.now()}${ext}`);
    },

});

function audiofileFilter(req, file, cb) {
    const ext = path.extname(file.originalname).toLocaleLowerCase();
    const allowed = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.webm', '.aac'];
    if (!allowed.includes(ext)) {
        const err = new Error('Only MP3, WAV, OGG, FLAC, M4A, AAC, and WEBM audio files are allowed');
        err.status = 400;
        return cb(err, false);
    }
    return cb(null, true);

}

const memberAudioUpload = multer({ storage: audioStorage, fileFilter: audiofileFilter, limits: { fileSize: 25 * 1024 * 1024 } });
const extendedAudioUpload = multer({ storage: audioStorage, fileFilter: audiofileFilter, limits: { fileSize: 80 * 1024 * 1024 } });

export function uploadMusicMedia(req, res, next) {
    const canUploadLong = req.user?.role === 'admin' || req.user?.role === 'trusted';
    const handler = (canUploadLong ? extendedAudioUpload : memberAudioUpload).single('music');
    handler(req, res, (err) => {
        if (err) {
            return res.status(err.status || 400).json({ error: err.message });
        }
        next();
    });
}


function fileFilter(req, file, cb) {
    const allowedStatic = ['image/png', 'image/jpeg', 'image/webp'];
    const isGif = file.mimetype === 'image/gif';

    if (isGif) {
        const canUseGif = req.user.role === 'admin' || req.user.role === 'trusted';
        if (!canUseGif) {
            const err = new Error('Unable to use animated GIFS');
            err.status = 403;
            return cb(err, false);
        }
        return cb(null, true);
    }

    if (!allowedStatic.includes(file.mimetype)) {
        const err = new Error('JPG, PNG, WEBP, and GIF, Images are allowed');
        err.status = 400;
        return cb(err, false);
    }
    cb(null, true);
}

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 10 * 1024 * 1024 },
})

export function uploadProfileMedia(req, res, next) {
    const handler = upload.fields([
        { name: 'avatar', maxCount: 1 },
        { name: 'banner', maxCount: 1 },
    ]);

    handler(req, res, (err) => {
        if (err) {
            return res.status(err.status || 400).json({ error: err.message });
        }
        next();
    });
}

export function uploadRoomBgMedia(req, res, next) {
    const handler = upload.single('background');
    handler(req, res, (err) => {
        if (err) {
            return res.status(err.status || 400).json({ error: err.message });
        }
        next();
    });
}

export function uploadChatImageMedia(req, res, next) {
    const handler = upload.single('image');
    handler(req, res, (err) => {
        if (err) {
            return res.status(err.status || 400).json({ error: err.message });
        }
        next();
    });
}

export function uploadStickerMedia(req, res, next) {
    const handler = upload.single('sticker');
    handler(req, res, (err) => {
        if (err) {
            return res.status(err.status || 400).json({ error: err.message });
        }
        next();
    });
}
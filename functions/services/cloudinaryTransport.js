const https = require("https");
const { v2: cloudinary } = require("cloudinary");

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Scoped to Cloudinary upload requests only (not global). Node's default
// happy-eyeballs path can fail in environments with broken IPv6 routes while
// IPv4 works; forcing IPv4 here avoids AggregateError ETIMEDOUT/ENETUNREACH.
const cloudinaryHttpsAgent = new https.Agent({
    keepAlive: true,
    family: 4,
    maxSockets: 10,
    maxFreeSockets: 5,
    timeout: 60000,
});

function cloudinaryConfigured() {
    return Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    );
}

function uploadImageBuffer(buffer, options = {}) {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                resource_type: "image",
                agent: cloudinaryHttpsAgent,
                ...options,
            },
            (error, uploaded) => (error ? reject(error) : resolve(uploaded))
        );

        const streamifier = require("streamifier");
        streamifier.createReadStream(buffer).pipe(stream);
    });
}

module.exports = {
    cloudinary,
    cloudinaryHttpsAgent,
    cloudinaryConfigured,
    uploadImageBuffer,
};

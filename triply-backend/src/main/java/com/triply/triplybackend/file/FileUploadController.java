package com.triply.triplybackend.file;

import com.triply.triplybackend.core.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * Image uploads (vehicle photos, profile pictures). Open to anonymous users
 * because drivers attach a car photo while registering, so it is limited by
 * size, by real file signature, and per IP.
 */
@RestController
public class FileUploadController {

    private static final long MAX_BYTES = 5L * 1024 * 1024;

    private final StoredFileRepository fileRepository;
    private final UploadProperties limits;
    private final java.util.concurrent.atomic.AtomicLong bytesToday = new java.util.concurrent.atomic.AtomicLong();
    private volatile java.time.LocalDate budgetDay = java.time.LocalDate.now();
    private final Path legacyUploadDir = Paths.get("uploads").toAbsolutePath().normalize();
    private final Map<String, Deque<Long>> uploadsByIp = new ConcurrentHashMap<>();

    public FileUploadController(StoredFileRepository fileRepository, UploadProperties limits) {
        this.fileRepository = fileRepository;
        this.limits = limits;
    }

    @PostMapping("/api/upload")
    public ResponseEntity<UploadResponse> uploadFile(@RequestParam("file") MultipartFile file, HttpServletRequest request)
            throws IOException {
        // getRemoteAddr() is the real client: Tomcat resolves it from Render's proxy hops (forward-headers-strategy=native).
        rateLimit(request.getRemoteAddr());
        if (file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please select a file to upload");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Images must be 5 MB or smaller");
        }
        spendDailyBudget(file.getSize());
        byte[] data = file.getBytes();
        String contentType = sniffImageType(data);
        if (contentType == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only JPEG, PNG, WebP or GIF images are allowed");
        }

        StoredFile stored = new StoredFile();
        stored.setId(UUID.randomUUID().toString().replace("-", ""));
        stored.setContentType(contentType);
        stored.setData(data);
        stored.setSize(data.length);
        fileRepository.save(stored);

        String url = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/uploads/").path(stored.getId()).toUriString();
        return ResponseEntity.ok(new UploadResponse(stored.getId(), url, contentType, data.length));
    }

    @GetMapping("/uploads/{id:.+}")
    public ResponseEntity<?> serve(@PathVariable String id) {
        var stored = fileRepository.findById(id);
        if (stored.isPresent()) {
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(stored.get().getContentType()))
                    .cacheControl(CacheControl.maxAge(30, TimeUnit.DAYS).cachePublic().immutable())
                    .header("X-Content-Type-Options", "nosniff")
                    .body(stored.get().getData());
        }
        // Files uploaded before images moved into the database.
        Path legacy = legacyUploadDir.resolve(id).normalize();
        if (legacy.startsWith(legacyUploadDir) && Files.isRegularFile(legacy)) {
            MediaType type = MediaTypeFactory.getMediaType(legacy.getFileName().toString())
                    .orElse(MediaType.APPLICATION_OCTET_STREAM);
            return ResponseEntity.ok().contentType(type).body(new FileSystemResource(legacy));
        }
        return ResponseEntity.notFound().build();
    }

    /** Trust the file's magic bytes, not the client's Content-Type (blocks SVG/HTML posing as images). */
    static String sniffImageType(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
            return "image/png";
        }
        if (b.length >= 6 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') {
            return "image/gif";
        }
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        return null;
    }

    private void rateLimit(String ip) {
        long now = System.currentTimeMillis();
        long windowStart = now - TimeUnit.HOURS.toMillis(1);
        Deque<Long> times = uploadsByIp.computeIfAbsent(ip, k -> new ArrayDeque<>());
        synchronized (times) {
            while (!times.isEmpty() && times.peekFirst() < windowStart) {
                times.pollFirst();
            }
            if (times.size() >= limits.maxPerHourPerIp()) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many uploads. Try again later.");
            }
            times.addLast(now);
        }
    }

    /** A total cap per day, so no number of IPs can fill the free database with images. */
    private synchronized void spendDailyBudget(long bytes) {
        java.time.LocalDate today = java.time.LocalDate.now();
        if (!today.equals(budgetDay)) {
            budgetDay = today;
            bytesToday.set(0);
        }
        if (bytesToday.get() + bytes > limits.maxBytesPerDay().toBytes()) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Upload limit reached for today. Try again tomorrow.");
        }
        bytesToday.addAndGet(bytes);
    }

    public record UploadResponse(String fileName, String fileUrl, String fileType, long size) {
    }
}

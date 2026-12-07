package com.triply.triplybackend.file;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/** Upload abuse limits ({@code triply.upload.*}). */
@Validated
@ConfigurationProperties(prefix = "triply.upload")
public record UploadProperties(@Min(1) int maxPerHourPerIp, @NotNull DataSize maxBytesPerDay) {
}

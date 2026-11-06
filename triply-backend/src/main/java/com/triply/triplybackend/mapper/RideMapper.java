package com.triply.triplybackend.mapper;

import com.triply.triplybackend.entity.Ride;
import com.triply.triplybackend.dto.responses.RideDTO;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

import java.util.List;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface RideMapper {

    RideDTO toDto(Ride ride);

    List<RideDTO> toDtoList(List<Ride> rides);
}

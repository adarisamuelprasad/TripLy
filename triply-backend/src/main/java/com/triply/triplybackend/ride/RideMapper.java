package com.triply.triplybackend.ride;

import com.triply.triplybackend.ride.dto.RideDTO;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

import java.util.List;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface RideMapper {

    RideDTO toDto(Ride ride);

    List<RideDTO> toDtoList(List<Ride> rides);
}

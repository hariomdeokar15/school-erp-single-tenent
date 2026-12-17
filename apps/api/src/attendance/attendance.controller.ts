import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Permission } from "@schoolerp/contracts";
import { Request } from "express";
import { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser, RequirePermissions } from "../auth/auth.decorators";
import { AttendanceService } from "./attendance.service";
import {
  AttendanceOverviewQueryDto,
  AttendanceDateQueryDto,
  CorrectAttendanceDto,
  SaveDailyAttendanceDto,
} from "./dto/attendance.dto";

@ApiTags("Attendance")
@ApiBearerAuth()
@Controller("attendance")
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get("overview")
  @RequirePermissions(Permission.ATTENDANCE_READ)
  schoolOverview(
    @Query() query: AttendanceOverviewQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.getSchoolOverview(query, actor);
  }

  @Get("my-sections")
  @RequirePermissions(Permission.ATTENDANCE_READ)
  mySections(
    @Query() query: AttendanceDateQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.mySections(actor, query.date);
  }

  @Get("sections/:sectionId/daily")
  @RequirePermissions(Permission.ATTENDANCE_READ)
  getDaily(
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Query() query: AttendanceDateQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.getDailyAttendance(sectionId, query.date, actor);
  }

  @Post("sections/:sectionId/daily")
  @RequirePermissions(Permission.ATTENDANCE_WRITE)
  saveDaily(
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() input: SaveDailyAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.attendance.saveDailyAttendance(
      sectionId,
      input,
      actor,
      this.auditContext(request),
    );
  }

  @Patch("records/:recordId/correction")
  @RequirePermissions(Permission.ATTENDANCE_WRITE)
  correct(
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @Body() input: CorrectAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.attendance.correctRecord(
      recordId,
      input,
      actor,
      this.auditContext(request),
    );
  }

  @Get("records/:recordId/corrections")
  @RequirePermissions(Permission.ATTENDANCE_READ)
  correctionHistory(
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.correctionHistory(recordId, actor);
  }

  private auditContext(request: Request) {
    return {
      ipAddress: request.ip || "unknown",
      userAgent: request.get("user-agent"),
      correlationId: (request as Request & { correlationId?: string })
        .correlationId,
    };
  }
}

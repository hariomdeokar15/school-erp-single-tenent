import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";
import { AttendanceStatus } from "./attendance-record.entity";

@Entity({ name: "attendance_corrections" })
@Index("IDX_attendance_corrections_record_created", [
  "attendanceRecordId",
  "createdAt",
])
export class AttendanceCorrection {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  attendanceRecordId!: string;

  @Column({
    type: "enum",
    enum: AttendanceStatus,
    enumName: "attendance_status",
  })
  previousStatus!: AttendanceStatus;

  @Column({
    type: "enum",
    enum: AttendanceStatus,
    enumName: "attendance_status",
  })
  newStatus!: AttendanceStatus;

  @Column({ type: "uuid" })
  actorId!: string;

  @Column({ type: "varchar", length: 500 })
  reason!: string;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}

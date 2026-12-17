import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export enum AttendanceStatus {
  PRESENT = "PRESENT",
  ABSENT = "ABSENT",
  LATE = "LATE",
  EXCUSED = "EXCUSED",
}

@Entity({ name: "attendance_records" })
@Index(
  "UQ_attendance_records_session_enrollment",
  ["sessionId", "enrollmentId"],
  {
    unique: true,
  },
)
@Index("IDX_attendance_records_enrollment", ["enrollmentId"])
export class AttendanceRecord {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  sessionId!: string;

  @Column({ type: "uuid" })
  enrollmentId!: string;

  @Column({
    type: "enum",
    enum: AttendanceStatus,
    enumName: "attendance_status",
  })
  status!: AttendanceStatus;

  @Column({ type: "uuid" })
  markedBy!: string;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}

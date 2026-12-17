import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "attendance_sessions" })
@Index("UQ_attendance_sessions_section_date", ["sectionId", "attendanceDate"], {
  unique: true,
})
export class AttendanceSession {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  sectionId!: string;

  @Column({ type: "date" })
  attendanceDate!: string;

  @Column({ type: "integer", default: 1 })
  version!: number;

  @Column({ type: "uuid" })
  markedBy!: string;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}

import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

// Stores request IDs so a mobile client can safely replay a timed-out request later.
@Entity({ name: "attendance_batch_requests" })
export class AttendanceBatchRequest {
  @PrimaryColumn({ type: "uuid" })
  requestId!: string;

  @Column({ type: "uuid" })
  actorId!: string;

  @Column({ type: "char", length: 64 })
  payloadHash!: string;

  @Column({ type: "uuid" })
  sessionId!: string;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}

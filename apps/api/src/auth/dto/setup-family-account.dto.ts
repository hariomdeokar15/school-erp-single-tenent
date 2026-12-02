import { IsString, MaxLength, MinLength } from "class-validator";

export class SetupFamilyAccountDto {
  @IsString()
  @MaxLength(43)
  token!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}

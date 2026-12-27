import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';

export class CreateSeasoningDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  forNoodles?: string;

  @IsOptional()
  @IsString()
  imageSrc?: string;

  @IsOptional()
  @IsString()
  overlayStyle?: string;

  @IsOptional()
  @IsInt()
  widthPercent?: number;

  @IsOptional()
  @IsInt()
  rotateDeg?: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

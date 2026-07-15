import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateConversationDto {
  @ApiProperty({
    description: 'Unique identifier for the end-user. Used for rate limiting and daily token budget tracking.',
    example: 'user-42',
  })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiPropertyOptional({
    description: 'Channel through which this conversation is initiated',
    enum: ['websocket', 'rest', 'widget'],
    default: 'rest',
    example: 'websocket',
  })
  @IsString()
  @IsOptional()
  @IsIn(['websocket', 'rest', 'widget'])
  channel?: string;
}
